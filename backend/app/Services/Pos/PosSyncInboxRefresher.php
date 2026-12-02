<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosDevice;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;

/**
 * Updates parent `pos_sync_inboxes` and `pos_devices.pending_queue_count` after failed item resolution.
 */
final class PosSyncInboxRefresher
{
    public function refreshIfClean(
        string $tenantId,
        PosSyncInbox $parentInbox,
        string $actorId,
        string $action,
        string $resolvedClientUuid,
    ): void {
        $meta = is_array($parentInbox->audit_metadata) ? $parentInbox->audit_metadata : [];
        $resolved = array_values(array_unique(array_merge((array) ($meta['resolved_client_uuids'] ?? []), [$resolvedClientUuid])));
        $meta['resolved_client_uuids'] = $resolved;

        $remainingPending = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('pos_sync_inbox_id', $parentInbox->id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        $parentInbox->forceFill([
            'status' => $remainingPending === 0 ? 'RESOLVED' : $parentInbox->status,
            'resolution_action' => $remainingPending === 0 ? ($parentInbox->resolution_action ? 'MIXED_ITEM_RESOLUTION' : $action) : $parentInbox->resolution_action,
            'resolved_by' => $remainingPending === 0 ? $actorId : $parentInbox->resolved_by,
            'resolved_at' => $remainingPending === 0 ? now() : $parentInbox->resolved_at,
            'audit_metadata' => $meta,
        ])->save();

        $branchPending = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $parentInbox->branch_id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        PosDevice::query()
            ->where('tenant_id', $tenantId)
            ->where('id', $parentInbox->device_id)
            ->update(['pending_queue_count' => $branchPending]);
    }
}
