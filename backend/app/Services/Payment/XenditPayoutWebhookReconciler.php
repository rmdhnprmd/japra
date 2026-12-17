<?php

declare(strict_types=1);

namespace App\Services\Payment;

use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Services\Hr\PayrollPayoutReversalService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Reconciles Xendit Payouts/Disbursements callbacks for payout_batch_items & payout_batches.
 * Replay-safe, preserves already-disbursed recipients, and triggers automatic GL reversal
 * to PAYROLL_PAYABLE (2120) when a disbursement fails asynchronously.
 */
final class XenditPayoutWebhookReconciler
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PayrollPayoutReversalService $reversalService,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function tryReconcile(
        string $tenantId,
        ?string $externalId,
        ?string $providerTxId,
        array $data,
        ?string $webhookEventId = null,
    ): bool {
        $row = DB::table('payout_batch_items')
            ->where('tenant_id', $tenantId)
            ->where(static function ($q) use ($externalId, $providerTxId): void {
                if ($providerTxId !== null && $providerTxId !== '') {
                    $q->orWhere('xendit_disbursement_id', $providerTxId)
                        ->orWhere('external_reference', $providerTxId);
                }
                if ($externalId !== null && $externalId !== '') {
                    $q->orWhere('external_reference', $externalId);
                    if (preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $externalId) === 1) {
                        $q->orWhere('id', $externalId);
                    }
                }
            })
            ->lockForUpdate()
            ->first();

        if ($row === null) {
            return false;
        }

        /** @var PayoutBatchItem|null $item */
        $item = PayoutBatchItem::query()->where('tenant_id', $tenantId)->lockForUpdate()->find((string) $row->id);
        if (! $item instanceof PayoutBatchItem) {
            return false;
        }

        if ($webhookEventId !== null && $webhookEventId !== '' && $item->last_webhook_event_id === $webhookEventId) {
            return true;
        }

        $incoming = strtoupper((string) ($data['status'] ?? ''));
        $nextTransferStatus = match ($incoming) {
            'COMPLETED', 'SUCCEEDED', 'SETTLED', 'DISBURSED' => 'DISBURSED',
            'FAILED', 'REJECTED', 'REVERSED', 'CANCELLED' => 'FAILED',
            default => 'PENDING',
        };
        $nextItemStatus = match ($nextTransferStatus) {
            'DISBURSED' => 'COMPLETED',
            'FAILED' => 'FAILED',
            default => 'PROCESSING',
        };

        $isTerminalDisbursed = $item->transfer_status === 'DISBURSED';
        $isTerminalReversedFail = $item->transfer_status === 'FAILED' && $item->reversal_journal_entry_id !== null;

        // Prevent stale PENDING or duplicate terminal callbacks from corrupting state
        if ($isTerminalDisbursed || ($isTerminalReversedFail && $nextTransferStatus !== 'DISBURSED')) {
            return true;
        }
        if ($item->transfer_status === 'FAILED' && $nextTransferStatus === 'PENDING') {
            return true;
        }

        $failureCode = $nextTransferStatus === 'FAILED'
            ? (string) ($data['failure_code'] ?? $data['error_code'] ?? 'DISBURSEMENT_FAILED')
            : null;
        $failureReason = $nextTransferStatus === 'FAILED'
            ? (string) ($data['failure_reason'] ?? $data['message'] ?? $failureCode)
            : null;

        $item->forceFill([
            'status' => $nextItemStatus,
            'transfer_status' => $nextTransferStatus,
            'xendit_disbursement_id' => $providerTxId ?: $item->xendit_disbursement_id,
            'external_reference' => $providerTxId ?: ($item->external_reference ?: $externalId),
            'provider_status' => $incoming !== '' ? $incoming : $nextItemStatus,
            'provider_updated_at' => now(),
            'last_webhook_event_id' => $webhookEventId ?: $item->last_webhook_event_id,
            'failure_code' => $failureCode,
            'failure_reason' => $failureReason,
            'disbursed_at' => $nextTransferStatus === 'DISBURSED' ? ($item->disbursed_at ?? now()) : $item->disbursed_at,
        ])->save();

        /** @var PayoutBatch|null $payoutBatch */
        $payoutBatch = PayoutBatch::query()->where('tenant_id', $tenantId)->lockForUpdate()->find($item->payout_batch_id);
        if (! $payoutBatch instanceof PayoutBatch) {
            return true;
        }

        /** @var PayrollBatch|null $payrollBatch */
        $payrollBatch = $payoutBatch->payroll_batch_id !== null
            ? PayrollBatch::query()->where('tenant_id', $tenantId)->lockForUpdate()->find($payoutBatch->payroll_batch_id)
            : null;

        if ($payrollBatch instanceof PayrollBatch) {
            if ($nextTransferStatus === 'FAILED') {
                $this->reversalService->reverseUnreversedFailedItems(
                    tenantId: $tenantId,
                    payoutBatch: $payoutBatch,
                    payrollBatch: $payrollBatch,
                    actorId: null,
                    postingDate: now(),
                    onlyItemIds: [$item->id],
                );
            }

            $summary = $this->reversalService->syncBatchStatuses($tenantId, $payoutBatch, $payrollBatch);
            $batchStatus = $summary['payout_status'];
        } else {
            $batchStatus = $nextItemStatus === 'FAILED' ? 'PARTIAL_FAILURE' : 'PROCESSING';
            $payoutBatch->forceFill(['status' => $batchStatus])->save();
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $payrollBatch?->branch_id ?? $payoutBatch->branch_id,
            actorId: null,
            eventType: 'XENDIT_PAYOUT_ITEM_RECONCILED',
            targetType: 'payout_batch',
            targetId: (string) $item->payout_batch_id,
            auditMetadata: [
                'payout_item_id' => (string) $item->id,
                'transfer_status' => $nextTransferStatus,
                'item_status' => $nextItemStatus,
                'batch_status' => $batchStatus,
                'webhook_event_id' => $webhookEventId,
            ],
        );

        return true;
    }
}
