<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Events\Pos\PosBatchCommittedEvent;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Idempotent per-receipt ingestion service called by ProcessPosSyncBatchJob (Horizon worker / sync queue).
 * Enforces Redis Redlock (`lock:pos_order_ingest:{tenant}:{uuid}`), Shift Handoff sync,
 * Case B QRIS Fallback conflict resolution, Stale (>30d) quarantine routing,
 * Granular failed-item isolation, Revoked PIN & Manual Clock anomaly detection, and Reverb broadcast.
 */
final class IngestPosOrderService
{
    public function __construct(
        private readonly PosOfflineShiftSyncService $shiftSync,
        private readonly PosSingleOrderIngester $orderIngester,
        private readonly PosOfflineVoidService $voidService,
        private readonly PosSyncAuditAndQuarantineService $auditService,
        private readonly PosSyncBatchNotifier $batchNotifier,
    ) {}

    public function processInboxBatch(PosSyncInbox $inbox): void
    {
        $tenantId = $inbox->tenant_id;
        $tenant = Tenant::query()->findOrFail($tenantId);
        $branch = Branch::query()->where('tenant_id', $tenantId)->findOrFail($inbox->branch_id);
        $device = PosDevice::query()->where('tenant_id', $tenantId)->findOrFail($inbox->device_id);
        $payload = is_array($inbox->payload) ? $inbox->payload : [];

        $inbox->forceFill(['status' => 'PROCESSING'])->save();

        // 1. Prepare offline shifts & record cash drawer movements first (FIFO), deferring shift closure until orders/voids are ingested
        foreach ((array) ($payload['shifts'] ?? []) as $shiftData) {
            if (is_array($shiftData)) {
                $this->shiftSync->prepareOfflineShift($tenantId, $branch, $device, $shiftData);
            }
        }

        // 2. Process individual receipts with granular failure isolation
        $committedUuids = [];
        $resolvedUuids = [];
        $failedCount = 0;
        $staleItems = [];
        $anomalies = [];

        foreach ((array) ($payload['orders'] ?? []) as $rawOrder) {
            if (! is_array($rawOrder)) {
                continue;
            }

            $clientUuid = (string) ($rawOrder['client_generated_uuid'] ?? '');
            $receiptNo = (string) ($rawOrder['receipt_number'] ?? 'OFF-UNKNOWN');
            if ($clientUuid === '' || ! Uuid::isValid($clientUuid)) {
                $failedCount++;
                $this->auditService->recordFailedItem($inbox, $branch->id, Uuid::v7()->toRfc4122(), $receiptNo, 'INVALID_CLIENT_UUID', 'Missing or invalid UUIDv7 client_generated_uuid.', $rawOrder);

                continue;
            }

            $lock = Cache::lock("lock:pos_order_ingest:{$tenantId}:{$clientUuid}", 30);
            if (! $lock->get()) {
                continue;
            }

            try {
                // Isolate each receipt in a PostgreSQL SAVEPOINT so a single malformed receipt never aborts the outer transaction (SQLSTATE[25P02]).
                $outcome = DB::connection('pgsql_write')->transaction(
                    fn (): array => $this->orderIngester->ingest($inbox, $branch, $device, $rawOrder, $payload),
                );
                match ($outcome['status']) {
                    'COMMITTED' => $committedUuids[] = $clientUuid,
                    'RESOLVED' => $resolvedUuids[] = $clientUuid,
                    'QUARANTINED' => $staleItems[] = ['uuid' => $clientUuid, 'receipt' => $receiptNo, 'raw' => $rawOrder],
                    'FAILED' => $failedCount++,
                    default => null,
                };
                if (! empty($outcome['anomaly_code'])) {
                    $anomalies[] = $outcome['anomaly_code'];
                }
            } catch (Throwable $exception) {
                $failedCount++;
                $this->auditService->recordFailedItem(
                    $inbox,
                    $branch->id,
                    $clientUuid,
                    $receiptNo,
                    'ORDER_INGEST_EXCEPTION',
                    mb_substr($exception->getMessage(), 0, 500),
                    $rawOrder,
                );
            } finally {
                try {
                    $lock->release();
                } catch (Throwable) {
                    // Never mask original ingestion result if cache lock release fails.
                }
            }
        }

        // 3. Process offline Same-Shift Voids with granular failure isolation
        foreach ((array) ($payload['voids'] ?? []) as $rawVoid) {
            if (! is_array($rawVoid)) {
                continue;
            }
            $voidOrderUuid = (string) ($rawVoid['order_client_generated_uuid'] ?? $rawVoid['order_client_uuid'] ?? '');
            $failureTargetUuid = Uuid::isValid($voidOrderUuid) ? $voidOrderUuid : Uuid::v7()->toRfc4122();
            try {
                $voidOutcome = DB::connection('pgsql_write')->transaction(
                    fn (): array => $this->voidService->ingestOfflineVoid($inbox, $branch, $rawVoid),
                );
                if ($voidOutcome['status'] === 'FAILED') {
                    $failedCount++;
                } elseif (! empty($voidOutcome['anomaly_code'])) {
                    $anomalies[] = $voidOutcome['anomaly_code'];
                }
            } catch (Throwable $exception) {
                $failedCount++;
                $this->auditService->recordFailedItem(
                    $inbox,
                    $branch->id,
                    $failureTargetUuid,
                    (string) ($rawVoid['receipt_number'] ?? 'VOID-OFFLINE'),
                    'VOID_INGEST_EXCEPTION',
                    mb_substr($exception->getMessage(), 0, 500),
                    $rawVoid,
                );
            }
        }

        // 4. Finalize offline-closed shifts AFTER orders & voids so server expected_closing_cash includes all cash sales/voids
        foreach ((array) ($payload['shifts'] ?? []) as $shiftData) {
            if (is_array($shiftData)) {
                $this->shiftSync->finalizeOfflineShiftClose($tenant, $branch, $device, $shiftData);
            }
        }

        // 5. Route stale (>30d) transactions to quarantine batch if present
        $quarantinedUuids = $this->auditService->quarantineStaleItems($tenantId, $branch, $device, $staleItems);

        $finalStatus = $failedCount > 0 ? 'FAILED' : 'COMMITTED';
        $inbox->forceFill([
            'status' => $finalStatus,
            'committed_at' => $failedCount === 0 ? now() : null,
            'failed_reason' => $failedCount > 0 ? "{$failedCount} receipt(s) isolated in pos_sync_failed_items." : null,
            'audit_metadata' => array_merge((array) $inbox->audit_metadata, [
                'committed_client_uuids' => array_values(array_unique($committedUuids)),
                'resolved_client_uuids' => array_values(array_unique($resolvedUuids)),
                'quarantined_acknowledged_uuids' => array_values(array_unique($quarantinedUuids)),
                'anomalies_detected' => array_values(array_unique($anomalies)),
            ]),
        ])->save();

        $pendingFailed = (int) PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->whereIn('item_status', ['FAILED_PENDING', 'RESUBMITTED'])
            ->count();

        $device->forceFill([
            'last_synced_at' => now(),
            'pending_queue_count' => $pendingFailed,
            'oldest_unsynced_tx_at' => $pendingFailed > 0 ? $device->oldest_unsynced_tx_at : null,
        ])->save();

        event(new PosBatchCommittedEvent(
            tenantId: $tenantId,
            deviceId: $device->id,
            batchId: $inbox->id,
            batchIdempotencyKey: $inbox->batch_idempotency_key,
            status: $finalStatus,
            committedClientUuids: array_values(array_unique($committedUuids)),
            resolvedClientUuids: array_values(array_unique($resolvedUuids)),
        ));

        $this->batchNotifier->notifyBatchOutcome($tenantId, $branch, $device, $inbox, $staleItems, $failedCount, $anomalies);
    }
}
