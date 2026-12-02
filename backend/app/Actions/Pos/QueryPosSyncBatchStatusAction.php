<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Services\Pos\IngestPosOrderService;

/**
 * Queries POS sync batch status, reconciles client receipt UUIDs, and self-heals stale
 * RECEIVED batches in local database-queue environments.
 */
final class QueryPosSyncBatchStatusAction
{
    public function __construct(
        private readonly PosTerminalSessionAction $terminalSession,
        private readonly IngestPosOrderService $ingester,
    ) {}

    /**
     * @return array<string, mixed>|null
     */
    public function getBatchStatus(Tenant $tenant, string $batchId): ?array
    {
        $inbox = PosSyncInbox::query()
            ->where('tenant_id', $tenant->id)
            ->where(static function ($q) use ($batchId): void {
                $q->where('id', $batchId)->orWhere('batch_idempotency_key', $batchId);
            })
            ->first();

        if (! $inbox instanceof PosSyncInbox) {
            return null;
        }

        // Self-heal stale RECEIVED batches in local database-queue dev environments when no pos-sync worker is running.
        if (
            $inbox->status === 'RECEIVED'
            && app()->isLocal()
            && config('queue.default') === 'database'
            && $inbox->received_at !== null
            && $inbox->received_at->lte(now()->subSeconds(5))
        ) {
            $lockedInbox = PosSyncInbox::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($inbox->id);

            if ($lockedInbox instanceof PosSyncInbox && $lockedInbox->status === 'RECEIVED') {
                $this->ingester->processInboxBatch($lockedInbox);
                $inbox = $lockedInbox->fresh() ?? $lockedInbox;
            }
        }

        $failedItems = PosSyncFailedItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('pos_sync_inbox_id', $inbox->id)
            ->get()
            ->map(static fn (PosSyncFailedItem $f): array => [
                'id' => $f->id,
                'client_generated_uuid' => $f->client_generated_uuid,
                'receipt_number' => $f->receipt_number,
                'error_code' => $f->error_code,
                'failure_reason' => $f->failure_reason,
                'item_status' => $f->item_status,
                'resolution_action' => $f->resolution_action,
            ])->values()->all();

        $reconcile = $this->reconcileBatch($inbox);

        return [
            'batch_id' => $inbox->id,
            'batch_idempotency_key' => $inbox->batch_idempotency_key,
            'status' => $inbox->status,
            'received_at' => $inbox->received_at?->toIso8601String(),
            'committed_at' => $inbox->committed_at?->toIso8601String(),
            'failed_reason' => $inbox->failed_reason,
            ...$reconcile,
            'failed_items' => $failedItems,
        ];
    }

    /**
     * @return array{committed_client_uuids: list<string>, resolved_client_uuids: list<string>, quarantined_acknowledged_uuids: list<string>}
     */
    public function reconcileBatch(PosSyncInbox $inbox): array
    {
        $orders = (array) ($inbox->payload['orders'] ?? []);
        $candidateUuids = array_values(array_filter(
            array_map(static fn ($o): ?string => is_array($o) && isset($o['client_generated_uuid']) ? (string) $o['client_generated_uuid'] : null, $orders),
        ));

        return $this->terminalSession->reconcileClientUuids($inbox->tenant_id, $inbox->device_id, $candidateUuids);
    }
}
