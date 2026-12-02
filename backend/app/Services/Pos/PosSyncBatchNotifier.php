<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosSyncInbox;
use App\Services\Notifications\NotificationDispatcher;

/**
 * Dispatches branch manager notifications after POS offline sync batch ingestion completes.
 */
final class PosSyncBatchNotifier
{
    public function __construct(
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  list<array{uuid: string, receipt: string, raw: array<string, mixed>}>  $staleItems
     * @param  list<string>  $anomalies
     */
    public function notifyBatchOutcome(
        string $tenantId,
        Branch $branch,
        PosDevice $device,
        PosSyncInbox $inbox,
        array $staleItems,
        int $failedCount,
        array $anomalies,
    ): void {
        if ($staleItems !== []) {
            $this->notifications->notifyRoles($tenantId, ['BRANCH_MANAGER'], [
                'category' => 'POS_SYNC',
                'severity' => 'WARNING',
                'title' => "Transaksi Offline Basi Terkarantina ({$device->device_name})",
                'body' => count($staleItems)." transaksi offline (>30 hari) dari {$device->device_name} masuk karantina audit.",
                'action_url' => '/pos',
                'target_type' => 'pos_sync_inbox',
                'target_id' => $inbox->id,
                'metadata' => [
                    'device_id' => $device->id,
                    'stale_count' => count($staleItems),
                ],
            ], branchId: $branch->id, includeTenantAdmins: true);
        } elseif ($failedCount > 0 || $anomalies !== []) {
            $this->notifications->notifyRoles($tenantId, ['BRANCH_MANAGER'], [
                'category' => 'POS_SYNC',
                'severity' => 'WARNING',
                'title' => "Sinkronisasi POS Perlu Perhatian ({$device->device_name})",
                'body' => $failedCount > 0
                    ? "{$failedCount} struk dari {$device->device_name} gagal diproses dan menunggu resolusi."
                    : "Terdeteksi anomali transaksi offline pada sinkronisasi {$device->device_name}.",
                'action_url' => '/pos',
                'target_type' => 'pos_sync_inbox',
                'target_id' => $inbox->id,
                'metadata' => [
                    'device_id' => $device->id,
                    'failed_count' => $failedCount,
                    'anomalies_detected' => array_values(array_unique($anomalies)),
                ],
            ], branchId: $branch->id, includeTenantAdmins: true);
        }
    }
}
