<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Jobs\Pos\ProcessPosSyncBatchJob;
use App\Models\PosDevice;
use App\Models\PosSyncInbox;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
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
        private readonly QuarantineDecommissionedBatchAction $quarantineAction,
        private readonly QueryPosSyncBatchStatusAction $statusQuery,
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
            Log::warning('pos.sync.decommissioned_device_quarantined', [
                'tenant_id' => $tenant->id,
                'branch_id' => $device->branch_id,
                'device_id' => $device->id,
            ]);

            return $this->quarantineAction->handle($tenant, $actor, $device, $payload, $ipAddress);
        }

        // 2. Duplicate batch idempotency key check -> return POS_SYNC_DUPLICATE_BATCH (HTTP 200 OK)
        $existing = PosSyncInbox::query()
            ->where('tenant_id', $tenant->id)
            ->where('batch_idempotency_key', $batchIdempotencyKey)
            ->first();

        if ($existing instanceof PosSyncInbox) {
            Log::info('pos.sync.duplicate_batch_ignored', [
                'tenant_id' => $tenant->id,
                'branch_id' => $device->branch_id,
                'device_id' => $device->id,
                'batch_id' => $existing->id,
            ]);

            $reconcile = $this->statusQuery->reconcileBatch($existing);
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
                Log::warning('pos.sync.clock_tampered', [
                    'tenant_id' => $tenant->id,
                    'branch_id' => $device->branch_id,
                    'device_id' => $device->id,
                    'drift_seconds' => $drift,
                ]);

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

        Log::info('pos.sync.batch_accepted', [
            'tenant_id' => $tenant->id,
            'branch_id' => $device->branch_id,
            'device_id' => $device->id,
            'batch_id' => $inbox->id,
            'receipt_count' => count((array) ($payload['orders'] ?? [])),
        ]);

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
        return $this->statusQuery->getBatchStatus($tenant, $batchId);
    }
}
