<?php

declare(strict_types=1);

namespace App\Services\Payment;

use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Reconciles Xendit XenPayouts disbursement callbacks for payout_batch_items & payout_batches.
 * Handles partial-failure batches cleanly without corrupting already-completed recipients.
 */
final class XenditPayoutWebhookReconciler
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function tryReconcile(
        string $tenantId,
        ?string $externalId,
        ?string $providerTxId,
        array $data,
    ): bool {
        $item = DB::table('payout_batch_items')
            ->where('tenant_id', $tenantId)
            ->where(static function ($q) use ($externalId, $providerTxId): void {
                if ($providerTxId !== null) {
                    $q->orWhere('xendit_disbursement_id', $providerTxId);
                }
                if ($externalId !== null && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $externalId) === 1) {
                    $q->orWhere('id', $externalId);
                }
            })
            ->lockForUpdate()
            ->first();

        if ($item === null) {
            return false;
        }

        $incoming = strtoupper((string) ($data['status'] ?? ''));
        $nextItemStatus = match ($incoming) {
            'COMPLETED', 'SUCCEEDED', 'SETTLED' => 'COMPLETED',
            'FAILED', 'REJECTED', 'REVERSED' => 'FAILED',
            default => 'PROCESSING',
        };

        // Idempotent terminal state guard
        if ($item->status !== 'COMPLETED') {
            DB::table('payout_batch_items')
                ->where('id', $item->id)
                ->update([
                    'status' => $nextItemStatus,
                    'xendit_disbursement_id' => $providerTxId ?? $item->xendit_disbursement_id,
                    'failure_code' => $nextItemStatus === 'FAILED'
                        ? (string) ($data['failure_code'] ?? $data['failure_reason'] ?? 'DISBURSEMENT_FAILED')
                        : null,
                    'updated_at' => now(),
                ]);
        }

        // Recompute parent payout_batches status for partial-failure visibility
        $counts = DB::table('payout_batch_items')
            ->where('tenant_id', $tenantId)
            ->where('payout_batch_id', $item->payout_batch_id)
            ->selectRaw('status, COUNT(*) AS cnt')
            ->groupBy('status')
            ->pluck('cnt', 'status')
            ->all();

        $total = array_sum(array_map('intval', $counts));
        $completed = (int) ($counts['COMPLETED'] ?? 0);
        $failed = (int) ($counts['FAILED'] ?? 0);

        $batchStatus = 'PROCESSING';
        if ($total > 0 && $completed === $total) {
            $batchStatus = 'COMPLETED';
        } elseif ($total > 0 && $failed === $total) {
            $batchStatus = 'FAILED';
        } elseif ($failed > 0 && ($completed + $failed) === $total) {
            $batchStatus = 'PARTIAL_FAILURE';
        } elseif ($failed > 0) {
            $batchStatus = 'PARTIAL_FAILURE';
        }

        DB::table('payout_batches')
            ->where('tenant_id', $tenantId)
            ->where('id', $item->payout_batch_id)
            ->update([
                'status' => $batchStatus,
                'updated_at' => now(),
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: null,
            actorId: null,
            eventType: 'XENDIT_PAYOUT_ITEM_RECONCILED',
            targetType: 'payout_batch',
            targetId: (string) $item->payout_batch_id,
            auditMetadata: [
                'payout_item_id' => (string) $item->id,
                'item_status' => $nextItemStatus,
                'batch_status' => $batchStatus,
            ],
        );

        return true;
    }
}
