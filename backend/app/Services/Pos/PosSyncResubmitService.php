<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Re-submits failed POS sync items (with optional line mapping edits) through `IngestPosOrderService`.
 */
final class PosSyncResubmitService
{
    public function __construct(
        private readonly IngestPosOrderService $ingester,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PosSyncInboxRefresher $inboxRefresher,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, item: PosSyncFailedItem}|array{ok: false, status: int, error: string, message: string}
     */
    public function resubmit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PosSyncFailedItem $item,
        PosSyncInbox $parentInbox,
        string $action,
        array $data,
        ?string $ipAddress,
    ): array {
        $orderPayload = is_array($item->payload) ? $item->payload : [];
        if ($action === 'EDIT_RESUBMIT' && ! empty($data['line_mappings']) && is_array($data['line_mappings'])) {
            $lines = (array) ($orderPayload['lines'] ?? []);
            foreach ($data['line_mappings'] as $idx => $mapping) {
                if (isset($lines[$idx]) && is_array($lines[$idx]) && is_array($mapping)) {
                    if (isset($mapping['product_id'])) {
                        $lines[$idx]['product_id'] = (string) $mapping['product_id'];
                    }
                    if (isset($mapping['sku'])) {
                        $lines[$idx]['sku'] = (string) $mapping['sku'];
                    }
                    if (isset($mapping['uom_name'])) {
                        $lines[$idx]['uom_name'] = (string) $mapping['uom_name'];
                    }
                }
            }
            $orderPayload['lines'] = $lines;
        }

        $newBatchKey = Uuid::v7()->toRfc4122();
        $resubmitInbox = PosSyncInbox::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'device_id' => $parentInbox->device_id,
            'batch_idempotency_key' => $newBatchKey,
            'payload' => ['orders' => [$orderPayload]],
            'received_at' => now(),
            'status' => 'RECEIVED',
            'audit_metadata' => ['resubmitted_from_failed_item_id' => $item->id],
        ]);

        $this->ingester->processInboxBatch($resubmitInbox);
        $resubmitInbox = $resubmitInbox->fresh();

        if ($resubmitInbox->status !== 'COMMITTED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'RESUBMIT_VALIDATION_FAILED',
                'message' => $resubmitInbox->failed_reason ?? 'Edited mapping still failed master data validation.',
            ];
        }

        DB::transaction(function () use ($tenant, $branch, $actor, $item, $parentInbox, $action, $newBatchKey, $data, $ipAddress): void {
            $item->forceFill([
                'item_status' => 'RESOLVED_COMMITTED',
                'resolution_action' => $action,
                'replaced_by_batch_key' => $newBatchKey,
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
                'resolution_notes' => $data['notes'] ?? "Resolved via {$action}",
            ])->save();

            $this->inboxRefresher->refreshIfClean($tenant->id, $parentInbox, $actor->id, $action, $item->client_generated_uuid);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'POS_SYNC_ITEM_RESOLVED',
                targetType: 'pos_sync_failed_item',
                targetId: $item->id,
                auditMetadata: ['resolution_action' => $action, 'replaced_by_batch_key' => $newBatchKey],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'item' => $item->fresh()];
    }
}
