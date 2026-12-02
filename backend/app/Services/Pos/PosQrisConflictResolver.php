<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Enums\SecurityAuditEventType;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PosDevice;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;

/**
 * Resolves Case B QRIS late settlement conflicts when a webhook settled while the tablet was offline.
 */
final class PosQrisConflictResolver
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly PosSyncAuditAndQuarantineService $auditService,
    ) {}

    /**
     * @param  array<string, mixed>  $rawOrder
     * @return array{status: string, anomaly_code: string}|null
     */
    public function resolveIfSettledConflict(
        string $tenantId,
        Branch $branch,
        PosDevice $device,
        array $rawOrder,
        string $clientUuid,
        string $receiptNo,
        CarbonInterface $txTime,
        ?string $abortedIntentId,
    ): ?array {
        if ($abortedIntentId === null) {
            return null;
        }

        $intent = PaymentTransaction::query()
            ->where('tenant_id', $tenantId)
            ->where('reference_type', 'POS_CHECKOUT_INTENT')
            ->where('reference_id', $abortedIntentId)
            ->lockForUpdate()
            ->first();

        if (! ($intent instanceof PaymentTransaction && $intent->status === 'SETTLED' && $intent->pos_order_id !== null)) {
            return null;
        }

        $actorId = (string) ($rawOrder['cashier_user_id'] ?? $device->active_cashier_user_id ?? $device->paired_by ?? '');
        $cashAmount = round((float) ($rawOrder['total_amount'] ?? 0), 4);

        if ($cashAmount > 0.0001 && $actorId !== '') {
            $this->ledger->post(
                tenantId: $tenantId,
                branchId: $branch->id,
                actorId: $actorId,
                sourceType: 'QRIS_LATE_CONFLICT_CASH',
                sourceId: $intent->pos_order_id,
                description: "Fallback cash suspense for settled QRIS {$receiptNo}",
                lines: [
                    ['coa_code' => SystemCoaCatalog::CASH, 'debit' => $cashAmount, 'memo' => "Cash drawer collected on fallback {$receiptNo}"],
                    ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'credit' => $cashAmount, 'memo' => 'Customer overpayment suspense (QRIS + Cash)'],
                ],
                postingDate: $txTime,
                idempotencyKey: $clientUuid,
            );
        }

        $this->auditService->upsertAnomalyAudit(
            tenantId: $tenantId,
            branchId: $branch->id,
            posOrderId: $intent->pos_order_id,
            shiftId: $rawOrder['pos_shift_id'] ?? null,
            cashierId: $actorId !== '' ? $actorId : null,
            ruleCode: SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value,
            discrepancyAmount: $cashAmount,
            details: [
                'case' => 'CASE_B_WEBHOOK_FIRST',
                'aborted_qris_intent_id' => $abortedIntentId,
                'fallback_cash_client_uuid' => $clientUuid,
                'fallback_receipt_number' => $receiptNo,
            ],
        );

        $intent->forceFill(['conflict_detected' => true])->save();

        return ['status' => 'RESOLVED', 'anomaly_code' => SecurityAuditEventType::QRIS_LATE_SETTLEMENT_CONFLICT->value];
    }
}
