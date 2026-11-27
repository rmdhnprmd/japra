<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Jobs\Pos\ProcessPosSyncBatchJob;
use App\Models\PosDevice;
use App\Models\PosQuarantinedItem;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\QuarantinedOfflineBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Pos\IngestPosOrderService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Durable Inbox Before ACK (`POST /api/pos/sync` -> HTTP 202 Accepted),
 * Duplicate Batch Idempotency (`POS_SYNC_DUPLICATE_BATCH` -> HTTP 200),
 * Decommissioned Device Quarantine (`403 POS_DEVICE_DECOMMISSIONED`),
 * Clock Skew Tampering Guard (`400 DEVICE_CLOCK_TAMPERED`),
 * and Batch Status Query (`GET /api/pos/sync/batch/{id}`).
 */
final class SyncPosBatchAction
{
    public function __construct(
        private readonly PosTerminalSessionAction $terminalSession,
        private readonly IngestPosOrderService $ingester,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $payload
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function ingestBatch(
        Tenant $tenant,
        User $actor,
        PosDevice $device,
        string $batchIdempotencyKey,
        array $payload,
        ?string $ipAddress = null,
    ): array {
        // 1. Decommissioned device quarantine (commits quarantine write before returning 403!)
        if ($device->status === 'DECOMMISSIONED') {
            $qBatchId = Uuid::v7()->toRfc4122();
            $orders = (array) ($payload['orders'] ?? []);

            $qBatch = QuarantinedOfflineBatch::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $device->branch_id,
                'device_id' => $device->id,
                'quarantine_batch_id' => $qBatchId,
                'reason_code' => 'POS_DEVICE_DECOMMISSIONED',
                'status' => 'PENDING_REVIEW',
                'payload' => $payload,
                'receipt_count' => count($orders),
                'total_amount' => array_sum(array_map(static fn ($o): float => is_array($o) ? (float) ($o['total_amount'] ?? 0) : 0.0, $orders)),
            ]);

            $acknowledged = [];
            foreach ($orders as $o) {
                if (! is_array($o) || empty($o['client_generated_uuid']) || ! Uuid::isValid((string) $o['client_generated_uuid'])) {
                    continue;
                }
                $cUuid = (string) $o['client_generated_uuid'];
                if (! PosQuarantinedItem::query()->where('tenant_id', $tenant->id)->where('client_generated_uuid', $cUuid)->exists()) {
                    PosQuarantinedItem::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $device->branch_id,
                        'device_id' => $device->id,
                        'quarantined_batch_ref_id' => $qBatch->id,
                        'client_generated_uuid' => $cUuid,
                        'receipt_number' => (string) ($o['receipt_number'] ?? 'OFF-QUAR'),
                        'reason_code' => 'POS_DEVICE_DECOMMISSIONED',
                        'status' => 'PENDING_REVIEW',
                        'payload' => $o,
                    ]);
                }
                $acknowledged[] = $cUuid;
            }

            // Persist quarantine durably despite returning HTTP 403 (TenantScope rolls back on >=400 if level > 0)
            $conn = DB::connection('pgsql_write');
            if ($conn->transactionLevel() > 0) {
                $conn->commit();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $device->branch_id,
                actorId: $actor->id,
                eventType: 'POS_DECOMMISSIONED_BATCH_QUARANTINED',
                ruleCode: RuleCode::POS_DEVICE_DECOMMISSIONED->value,
                targetType: 'quarantined_offline_batch',
                targetId: $qBatch->id,
                auditMetadata: ['quarantine_batch_id' => $qBatch->id, 'receipt_count' => count($acknowledged)],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyRoles($tenant->id, ['BRANCH_MANAGER'], [
                'category' => 'POS_SYNC',
                'severity' => 'DANGER',
                'title' => "Batch POS Terkarantina: {$device->device_name}",
                'body' => count($acknowledged)." struk dari perangkat nonaktif {$device->device_name} masuk karantina dan butuh peninjauan.",
                'action_url' => '/pos',
                'target_type' => 'quarantined_offline_batch',
                'target_id' => $qBatch->id,
                'metadata' => [
                    'device_id' => $device->id,
                    'receipt_count' => count($acknowledged),
                ],
            ], branchId: $device->branch_id, includeTenantAdmins: true);

            $block = new StructuredBlockPayload(
                ruleCode: RuleCode::POS_DEVICE_DECOMMISSIONED,
                responseCategory: RuleCode::POS_DEVICE_DECOMMISSIONED->category(),
                i18nKey: 'pos.device.decommissioned',
                userMessage: 'This POS device has been decommissioned. Uploaded receipts were placed into Quarantine for Tenant Admin review.',
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'quarantine_batch_id' => $qBatch->id,
                    'quarantined_acknowledged_uuids' => $acknowledged,
                ],
            );

            return ['http_status' => Response::HTTP_FORBIDDEN, 'body' => $block->toArray()];
        }

        // 2. Duplicate batch idempotency key check -> return POS_SYNC_DUPLICATE_BATCH (HTTP 200 OK)
        $existing = PosSyncInbox::query()
            ->where('tenant_id', $tenant->id)
            ->where('batch_idempotency_key', $batchIdempotencyKey)
            ->first();

        if ($existing instanceof PosSyncInbox) {
            $reconcile = $this->reconcileBatch($existing);
            $event = new StructuredBlockPayload(
                ruleCode: RuleCode::POS_SYNC_DUPLICATE_BATCH,
                responseCategory: RuleCode::POS_SYNC_DUPLICATE_BATCH->category(),
                i18nKey: 'pos.sync.duplicate_batch',
                userMessage: 'Batch transaksi telah diterima sebelumnya. Mempertahankan status commit saat ini.',
                nextStepActor: 'NONE',
                auditMetadata: [
                    'duplicate' => true,
                    'inbox_status' => $existing->status,
                    ...$reconcile,
                ],
            );

            return [
                'http_status' => Response::HTTP_OK,
                'body' => [
                    'success' => true,
                    'data' => [
                        'batch_id' => $existing->id,
                        'batch_idempotency_key' => $existing->batch_idempotency_key,
                        'status' => $existing->status,
                        'total_receipts' => count((array) ($existing->payload['orders'] ?? [])),
                    ],
                    'rule_event' => $event->toArray(),
                ],
            ];
        }

        // 3. Anti-clock tampering check (> 15 min without valid calibration)
        if (! empty($payload['client_time_utc']) && ! ($payload['manual_clock_calibrated'] ?? false)) {
            $clientTime = Carbon::parse((string) $payload['client_time_utc']);
            $drift = abs(now()->diffInSeconds($clientTime, false));
            if ($drift > 900) {
                $block = new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::DEVICE_CLOCK_TAMPERED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.device_clock_tampered',
                    userMessage: 'Device clock drift exceeds 15 minutes without emergency offline calibration.',
                    nextStepActor: 'BRANCH_MANAGER',
                    auditMetadata: ['drift_seconds' => $drift],
                );

                return ['http_status' => Response::HTTP_BAD_REQUEST, 'body' => $block->toArray()];
            }
        }

        // 4. Durable Inbox Before ACK -> Write to pos_sync_inbox, dispatch afterCommit job, respond HTTP 202
        $inbox = PosSyncInbox::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $device->branch_id,
            'device_id' => $device->id,
            'batch_idempotency_key' => $batchIdempotencyKey,
            'payload' => $payload,
            'received_at' => now(),
            'status' => 'RECEIVED',
            'audit_metadata' => [
                'actor_id' => $actor->id,
                'receipt_count' => count((array) ($payload['orders'] ?? [])),
            ],
        ]);

        if (app()->isLocal() && config('queue.default') === 'database') {
            ProcessPosSyncBatchJob::dispatchAfterResponse($tenant->id, $inbox->id);
        } else {
            ProcessPosSyncBatchJob::dispatch($tenant->id, $inbox->id);
        }

        return [
            'http_status' => Response::HTTP_ACCEPTED,
            'body' => [
                'status' => 'RECEIVED',
                'batch_id' => $inbox->id,
                'batch_idempotency_key' => $inbox->batch_idempotency_key,
                'sync_acked_at' => $inbox->received_at?->toIso8601String(),
                'total_receipts' => count((array) ($payload['orders'] ?? [])),
            ],
        ];
    }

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
    private function reconcileBatch(PosSyncInbox $inbox): array
    {
        $orders = (array) ($inbox->payload['orders'] ?? []);
        $candidateUuids = array_values(array_filter(
            array_map(static fn ($o): ?string => is_array($o) && isset($o['client_generated_uuid']) ? (string) $o['client_generated_uuid'] : null, $orders),
        ));

        return $this->terminalSession->reconcileClientUuids($inbox->tenant_id, $inbox->device_id, $candidateUuids);
    }
}
