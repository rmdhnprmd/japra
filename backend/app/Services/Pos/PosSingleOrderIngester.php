<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosQuarantinedItem;
use App\Models\PosSyncInbox;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Ingests a single offline POS order receipt: deduplication, >30d stale check,
 * Case B QRIS conflict resolution, line/price/tax validation, atomic commit, and anomaly detection.
 */
final class PosSingleOrderIngester
{
    public function __construct(
        private readonly PosStockAndLedgerHelper $helper,
        private readonly PosOfflineShiftSyncService $shiftSync,
        private readonly PosQrisConflictResolver $qrisConflict,
        private readonly PosOrderLineValidator $lineValidator,
        private readonly PosOrderAnomalyDetector $anomalyDetector,
        private readonly PosSyncAuditAndQuarantineService $auditService,
    ) {}

    /**
     * @param  array<string, mixed>  $rawOrder
     * @param  array<string, mixed>  $batchPayload
     * @return array{status: string, anomaly_code?: string}
     */
    public function ingest(
        PosSyncInbox $inbox,
        Branch $branch,
        PosDevice $device,
        array $rawOrder,
        array $batchPayload,
    ): array {
        $tenantId = $inbox->tenant_id;
        $clientUuid = (string) $rawOrder['client_generated_uuid'];
        $receiptNo = (string) ($rawOrder['receipt_number'] ?? 'OFF-'.substr($clientUuid, 0, 8));

        // 1. Check Layer 3 PostgreSQL deduplication across pos_orders & pos_quarantined_items
        if (PosOrder::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $clientUuid)->exists()) {
            return ['status' => 'COMMITTED'];
        }
        if (PosQuarantinedItem::query()->where('tenant_id', $tenantId)->where('client_generated_uuid', $clientUuid)->exists()) {
            return ['status' => 'RESOLVED'];
        }

        $txTime = Carbon::parse((string) ($rawOrder['transaction_timestamp'] ?? now()));

        // 2. Stale (> 30 days) offline transaction quarantine (PRD 04)
        if ($txTime->lt(now()->subDays(30))) {
            return ['status' => 'QUARANTINED'];
        }

        // 3. Check Case B QRIS Late Settlement Conflict (webhook already SETTLED while tablet was offline)
        $abortedIntentId = isset($rawOrder['aborted_qris_intent_id']) && Uuid::isValid((string) $rawOrder['aborted_qris_intent_id'])
            ? (string) $rawOrder['aborted_qris_intent_id']
            : null;
        $qrisOutcome = $this->qrisConflict->resolveIfSettledConflict(
            $tenantId,
            $branch,
            $device,
            $rawOrder,
            $clientUuid,
            $receiptNo,
            $txTime,
            $abortedIntentId,
        );
        if ($qrisOutcome !== null) {
            return $qrisOutcome;
        }

        // 4. Resolve or create Shift
        $shift = $this->shiftSync->resolveShiftForOrder($tenantId, $branch, $device, $rawOrder);
        $actorId = (string) ($rawOrder['cashier_user_id'] ?? $shift->cashier_user_id);

        // 5. Resolve product lines (isolate failures per receipt!)
        $lineResult = $this->lineValidator->validateAndResolve($inbox, $branch, $shift, $rawOrder, $clientUuid, $receiptNo);
        if (! $lineResult['ok']) {
            return ['status' => 'FAILED'];
        }

        $rawDiscountOrder = (float) ($rawOrder['discount_amount'] ?? 0);
        if ($rawDiscountOrder < 0.0) {
            $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_DISCOUNT_AMOUNT', 'Order discount cannot be negative.', $rawOrder, $shift);

            return ['status' => 'FAILED'];
        }

        $computedTotals = $this->helper->computeOrderTotals(
            $branch,
            $lineResult['calc_lines'],
            max(0.0, round($rawDiscountOrder - $lineResult['line_discount_sum'])),
        );

        $rawOrderType = strtoupper(trim((string) ($rawOrder['order_type'] ?? ($rawOrder['snapshot']['order_type'] ?? 'DIRECT'))));
        $orderType = in_array($rawOrderType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawOrderType : 'DIRECT';
        $rawOrderLabel = $rawOrder['order_label'] ?? ($rawOrder['snapshot']['order_label'] ?? null);
        $trimmedOrderLabel = is_scalar($rawOrderLabel) ? trim((string) $rawOrderLabel) : '';
        $orderLabel = $trimmedOrderLabel !== '' ? mb_substr($trimmedOrderLabel, 0, 60) : null;

        // 6. Commit immutable order using server-computed arithmetic totals (prevents client total/tax manipulation)
        $commit = $this->helper->commitImmutableOrder(
            tenantId: $tenantId,
            branch: $branch,
            shiftId: $shift->id,
            deviceId: $device->id,
            actorId: $actorId,
            resolvedLines: $lineResult['resolved_lines'],
            orderMeta: [
                'client_generated_uuid' => $clientUuid,
                'aborted_qris_intent_id' => $abortedIntentId,
                'receipt_number' => $receiptNo,
                'payment_method' => (string) ($rawOrder['payment_method'] ?? 'CASH'),
                'subtotal_amount' => $computedTotals['subtotal_amount'],
                'discount_amount' => $computedTotals['discount_amount'],
                'tax_amount' => $computedTotals['tax_amount'],
                'service_charge_amount' => $computedTotals['service_charge_amount'],
                'total_amount' => $computedTotals['total_amount'],
                'transaction_timestamp' => $txTime,
                'cashier_user_id' => $actorId,
                'customer_id' => $rawOrder['customer_id'] ?? null,
                'snapshot' => array_merge((array) ($rawOrder['snapshot'] ?? []), [
                    'order_type' => $orderType,
                    'order_label' => $orderLabel,
                    'manual_clock_calibrated' => (bool) ($rawOrder['manual_clock_calibrated'] ?? ($batchPayload['manual_clock_calibrated'] ?? false)),
                    'authorizer_user_id' => $rawOrder['authorizer_user_id'] ?? null,
                    'authorizer_pin_version' => $rawOrder['authorizer_pin_version'] ?? null,
                ]),
            ],
        );

        // 7. Anomaly Checks: Catalog Price Variance, Excessive Offline Discount, Client Total Tamper, Revoked BM PIN, Clock Calibration
        $anomalyDetected = $this->anomalyDetector->detectAndRecord(
            $tenantId,
            $branch,
            $shift,
            $commit['order'],
            $actorId,
            $rawOrder,
            $batchPayload,
            $computedTotals,
            $lineResult['price_variance_total'],
        );

        return [
            'status' => 'COMMITTED',
            ...($anomalyDetected !== null ? ['anomaly_code' => $anomalyDetected] : []),
        ];
    }
}
