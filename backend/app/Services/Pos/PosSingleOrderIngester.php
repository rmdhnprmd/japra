<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Crm\ManageLoyaltyAccountAction;
use App\Actions\Crm\ManageVoucherAction;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosPaymentChannel;
use App\Models\PosQuarantinedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Services\Crm\CrmEntitlementGuard;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Ingests a single offline POS order receipt: deduplication, >30d stale check,
 * Case B QRIS conflict resolution, line/price/tax/voucher/loyalty/split-tender validation,
 * atomic commit, and anomaly detection.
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
        private readonly ManageVoucherAction $voucherAction,
        private readonly ManageLoyaltyAccountAction $loyaltyAction,
        private readonly CrmEntitlementGuard $crmEntitlement,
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

        $afterLineDisc = 0.0;
        foreach ($lineResult['calc_lines'] as $cl) {
            $afterLineDisc += max(0.0, round($cl['qty'] * $cl['unit_price']) - $cl['discount_amount']);
        }

        $customerId = isset($rawOrder['customer_id']) && is_string($rawOrder['customer_id']) && Uuid::isValid($rawOrder['customer_id'])
            ? trim($rawOrder['customer_id'])
            : null;

        $tenant = Tenant::query()->findOrFail($tenantId);
        $voucherCode = isset($rawOrder['voucher_code']) && is_string($rawOrder['voucher_code']) && trim($rawOrder['voucher_code']) !== ''
            ? strtoupper(trim($rawOrder['voucher_code']))
            : null;
        $voucherDiscount = 0.0;

        if ($voucherCode !== null) {
            if ($this->crmEntitlement->check($tenant) !== null) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'CRM_NOT_ENTITLED', 'CRM voucher usage requires an active CRM entitlement.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }

            $vCheck = $this->voucherAction->validateVoucher($tenant, $voucherCode, $afterLineDisc, $customerId, $txTime);
            if (! $vCheck['ok']) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, $vCheck['error'], $vCheck['message'], $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }
            $voucherDiscount = (float) $vCheck['discount_amount'];
        }

        $manualCartDiscount = max(0.0, round($rawDiscountOrder - $lineResult['line_discount_sum'] - $voucherDiscount));
        $cartDiscountTotal = round($manualCartDiscount + $voucherDiscount, 4);

        $computedTotals = $this->helper->computeOrderTotals(
            $branch,
            $lineResult['calc_lines'],
            $cartDiscountTotal,
        );

        $redeemedPoints = max(0, (int) ($rawOrder['redeemed_points'] ?? ($rawOrder['loyalty_points_redeemed'] ?? 0)));
        $loyaltyRedeemAmount = 0.0;
        if ($redeemedPoints > 0) {
            if ($customerId === null) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'CUSTOMER_REQUIRED_FOR_LOYALTY', 'Customer ID is required to redeem loyalty points.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }
            if ($this->crmEntitlement->check($tenant) !== null) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'CRM_NOT_ENTITLED', 'CRM loyalty redemption requires an active CRM entitlement.', $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }

            $preview = $this->loyaltyAction->previewRedemption($tenantId, $customerId, $redeemedPoints);
            if (! $preview['ok']) {
                $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, $preview['error'], $preview['message'], $rawOrder, $shift);

                return ['status' => 'FAILED'];
            }
            $loyaltyRedeemAmount = min($computedTotals['total_amount'], (float) $preview['monetary_value']);
        }

        $netPayableTotal = max(0.0, round($computedTotals['total_amount'] - $loyaltyRedeemAmount, 4));

        // Validate split-tender payments if provided
        $rawPayments = is_array($rawOrder['payments'] ?? null) ? $rawOrder['payments'] : [];
        if ($rawPayments !== []) {
            $paymentSum = 0.0;
            foreach ($rawPayments as $rawPay) {
                if (! is_array($rawPay)) {
                    continue;
                }
                $amt = round((float) ($rawPay['amount'] ?? 0), 4);
                if ($amt < 0.0) {
                    $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_PAYMENT_AMOUNT', 'Split payment amount cannot be negative.', $rawOrder, $shift);

                    return ['status' => 'FAILED'];
                }
                $paymentSum = round($paymentSum + $amt, 4);

                $chanId = isset($rawPay['pos_payment_channel_id']) && is_string($rawPay['pos_payment_channel_id']) && Uuid::isValid($rawPay['pos_payment_channel_id'])
                    ? $rawPay['pos_payment_channel_id']
                    : null;
                if ($chanId !== null) {
                    $channel = PosPaymentChannel::query()
                        ->where('tenant_id', $tenantId)
                        ->where('id', $chanId)
                        ->where(static function ($q) use ($branch): void {
                            $q->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                        })
                        ->first();
                    if (! $channel instanceof PosPaymentChannel) {
                        $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'INVALID_PAYMENT_CHANNEL', 'Selected POS payment channel does not belong to this branch.', $rawOrder, $shift);

                        return ['status' => 'FAILED'];
                    }
                    if ($channel->requires_edc_details && trim((string) ($rawPay['approval_code'] ?? '')) === '') {
                        $this->auditService->recordFailedItem($inbox, $branch->id, $clientUuid, $receiptNo, 'EDC_APPROVAL_CODE_REQUIRED', "EDC approval code is required for {$channel->name}.", $rawOrder, $shift);

                        return ['status' => 'FAILED'];
                    }
                }
            }

            if (abs($paymentSum - $netPayableTotal) > 1.0) {
                $this->auditService->recordFailedItem(
                    $inbox,
                    $branch->id,
                    $clientUuid,
                    $receiptNo,
                    'PAYMENT_TOTAL_MISMATCH',
                    sprintf('Split payment total (%.2f) does not match net payable total (%.2f).', $paymentSum, $netPayableTotal),
                    $rawOrder,
                    $shift,
                );

                return ['status' => 'FAILED'];
            }
        }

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
                'pos_payment_channel_id' => $rawOrder['pos_payment_channel_id'] ?? null,
                'approval_code' => $rawOrder['approval_code'] ?? null,
                'rrn' => $rawOrder['rrn'] ?? null,
                'last4' => $rawOrder['last4'] ?? null,
                'payments' => $rawPayments,
                'subtotal_amount' => $computedTotals['subtotal_amount'],
                'discount_amount' => $computedTotals['discount_amount'],
                'tax_amount' => $computedTotals['tax_amount'],
                'service_charge_amount' => $computedTotals['service_charge_amount'],
                'total_amount' => $netPayableTotal,
                'voucher_code' => $voucherCode,
                'voucher_discount_amount' => $voucherDiscount,
                'redeemed_points' => $redeemedPoints,
                'loyalty_redeem_amount' => $loyaltyRedeemAmount,
                'gross_for_voucher' => $afterLineDisc,
                'transaction_timestamp' => $txTime,
                'cashier_user_id' => $actorId,
                'customer_id' => $customerId,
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
        $anomalyComputed = [
            ...$computedTotals,
            'total_amount' => $netPayableTotal,
            'manual_discount_amount' => max(0.0, round($computedTotals['discount_amount'] - $voucherDiscount, 4)),
        ];
        $anomalyDetected = $this->anomalyDetector->detectAndRecord(
            $tenantId,
            $branch,
            $shift,
            $commit['order'],
            $actorId,
            $rawOrder,
            $batchPayload,
            $anomalyComputed,
            $lineResult['price_variance_total'],
        );

        return [
            'status' => 'COMMITTED',
            ...($anomalyDetected !== null ? ['anomaly_code' => $anomalyDetected] : []),
        ];
    }
}
