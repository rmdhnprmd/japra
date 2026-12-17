<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Database\Connection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Throwable;

/**
 * Platform Queue Ops & Dead-Letter / Webhook Replay Console (L2-INF-03).
 * Operates exclusively via pgsql_super_admin on global queue & webhook inbox tables
 * and records every retry/forget/replay action to immutable platform_audit_logs.
 */
final class ManagePlatformQueueOpsAction
{
    /** @var list<string> */
    private const CANONICAL_QUEUES = ['default', 'webhooks', 'pos-sync', 'notifications'];

    private const DEAD_LETTER_ALERT_THRESHOLD = 1;

    private const BACKLOG_ALERT_THRESHOLD = 50;

    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function getOverview(?string $webhookFilter = null): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $queueDriver = (string) config('queue.default', 'database');
        $broadcastDriver = (string) config('broadcasting.default', 'null');

        $queueDepths = $this->collectQueueDepths($conn, $queueDriver);

        $failedJobsRows = $conn->table('failed_jobs')
            ->orderByDesc('failed_at')
            ->limit(100)
            ->get(['id', 'uuid', 'connection', 'queue', 'payload', 'exception', 'failed_at']);

        $failedJobs = $failedJobsRows->map(function (object $row): array {
            $payload = is_string($row->payload) ? json_decode($row->payload, true) : null;
            $jobName = is_array($payload)
                ? (string) ($payload['displayName'] ?? data_get($payload, 'data.commandName', 'UnknownJob'))
                : 'UnknownJob';

            return [
                'id' => (int) $row->id,
                'uuid' => (string) $row->uuid,
                'connection' => (string) $row->connection,
                'queue' => (string) $row->queue,
                'job_name' => $jobName,
                'exception_summary' => $this->summarizeException((string) $row->exception),
                'failed_at' => (string) $row->failed_at,
            ];
        })->values()->all();

        $normalizedFilter = strtoupper(trim((string) ($webhookFilter ?? '')));
        $paymentStatuses = $this->resolvePaymentWebhookStatuses($normalizedFilter);
        $channelStatuses = $this->resolveChannelWebhookStatuses($normalizedFilter);

        $failedPaymentWebhooks = $conn->table('payment_webhook_events')
            ->whereIn('status', $paymentStatuses)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get([
                'id',
                'provider',
                'event_id',
                'event_type',
                'resolved_tenant_id',
                'status',
                'failure_reason',
                'processed_at',
                'created_at',
            ])
            ->map(static fn (object $row): array => [
                'kind' => 'PAYMENT',
                'id' => (string) $row->id,
                'provider' => (string) $row->provider,
                'event_id' => (string) $row->event_id,
                'event_type' => (string) $row->event_type,
                'external_shop_id' => null,
                'resolved_tenant_id' => $row->resolved_tenant_id !== null ? (string) $row->resolved_tenant_id : null,
                'status' => (string) $row->status,
                'failure_reason' => $row->failure_reason !== null ? (string) $row->failure_reason : null,
                'processed_at' => $row->processed_at !== null ? (string) $row->processed_at : null,
                'created_at' => (string) $row->created_at,
            ])
            ->values()
            ->all();

        $failedChannelWebhooks = $conn->table('channel_webhook_events')
            ->whereIn('status', $channelStatuses)
            ->orderByDesc('created_at')
            ->limit(100)
            ->get([
                'id',
                'provider',
                'event_id',
                'external_shop_id',
                'resolved_tenant_id',
                'status',
                'failure_reason',
                'processed_at',
                'created_at',
            ])
            ->map(static fn (object $row): array => [
                'kind' => 'CHANNEL',
                'id' => (string) $row->id,
                'provider' => (string) $row->provider,
                'event_id' => (string) $row->event_id,
                'event_type' => 'CHANNEL_EVENT',
                'external_shop_id' => (string) $row->external_shop_id,
                'resolved_tenant_id' => $row->resolved_tenant_id !== null ? (string) $row->resolved_tenant_id : null,
                'status' => (string) $row->status,
                'failure_reason' => $row->failure_reason !== null ? (string) $row->failure_reason : null,
                'processed_at' => $row->processed_at !== null ? (string) $row->processed_at : null,
                'created_at' => (string) $row->created_at,
            ])
            ->values()
            ->all();

        $pendingJobsTotal = array_sum(array_map(
            static fn (array $q): int => (int) $q['pending_count'],
            $queueDepths,
        ));
        $failedJobsCount = (int) $conn->table('failed_jobs')->count();
        $failedPaymentCount = (int) $conn->table('payment_webhook_events')
            ->whereIn('status', ['FAILED', 'UNMATCHED_TENANT'])
            ->count();
        $failedChannelCount = (int) $conn->table('channel_webhook_events')
            ->whereIn('status', ['FAILED', 'UNMATCHED_SHOP'])
            ->count();

        $deadLetterTotal = $failedJobsCount + $failedPaymentCount + $failedChannelCount;

        return [
            'checked_at' => now()->toIso8601String(),
            'queue_driver' => $queueDriver,
            'broadcast_driver' => $broadcastDriver,
            'summary' => [
                'pending_jobs' => $pendingJobsTotal,
                'failed_jobs_count' => $failedJobsCount,
                'failed_payment_webhooks_count' => $failedPaymentCount,
                'failed_channel_webhooks_count' => $failedChannelCount,
                'dead_letter_alert' => $deadLetterTotal >= self::DEAD_LETTER_ALERT_THRESHOLD,
                'backlog_alert' => $pendingJobsTotal >= self::BACKLOG_ALERT_THRESHOLD,
                'dead_letter_threshold' => self::DEAD_LETTER_ALERT_THRESHOLD,
                'backlog_threshold' => self::BACKLOG_ALERT_THRESHOLD,
            ],
            'queue_depths' => $queueDepths,
            'failed_jobs' => $failedJobs,
            'failed_payment_webhooks' => $failedPaymentWebhooks,
            'failed_channel_webhooks' => $failedChannelWebhooks,
        ];
    }

    /**
     * @param  list<string>  $uuids
     * @return array<string, mixed>
     */
    public function retryFailedJobs(PlatformUser $actor, array $uuids, ?string $ipAddress): array
    {
        $uniqueUuids = array_values(array_unique(array_map('strval', $uuids)));
        $conn = DB::connection('pgsql_super_admin');

        $retried = [];
        $skippedMissing = [];

        foreach ($uniqueUuids as $uuid) {
            $lock = Cache::lock("platform:queue:retry:{$uuid}", 30);
            if (! $lock->get()) {
                $skippedMissing[] = $uuid;

                continue;
            }

            try {
                $exists = $conn->table('failed_jobs')->where('uuid', $uuid)->exists();
                if (! $exists) {
                    $skippedMissing[] = $uuid;

                    continue;
                }

                Artisan::call('queue:retry', ['id' => [$uuid]]);
                $retried[] = $uuid;
            } finally {
                $lock->release();
            }
        }

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_FAILED_JOBS_RETRIED',
            targetType: 'failed_jobs',
            auditMetadata: [
                'requested_count' => count($uniqueUuids),
                'retried_uuids' => $retried,
                'skipped_missing_uuids' => $skippedMissing,
                'actor_role' => $actor->platform_role,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'retried_count' => count($retried),
            'skipped_missing_count' => count($skippedMissing),
            'retried_uuids' => $retried,
            'skipped_missing_uuids' => $skippedMissing,
        ];
    }

    /**
     * @param  list<string>  $uuids
     * @return array<string, mixed>
     */
    public function forgetFailedJobs(PlatformUser $actor, array $uuids, ?string $ipAddress): array
    {
        $uniqueUuids = array_values(array_unique(array_map('strval', $uuids)));
        $conn = DB::connection('pgsql_super_admin');

        $existing = $conn->table('failed_jobs')
            ->whereIn('uuid', $uniqueUuids)
            ->pluck('uuid')
            ->map(static fn (mixed $u): string => (string) $u)
            ->all();

        $deletedCount = $existing !== []
            ? (int) $conn->table('failed_jobs')->whereIn('uuid', $existing)->delete()
            : 0;

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_FAILED_JOBS_FORGOTTEN',
            targetType: 'failed_jobs',
            auditMetadata: [
                'deleted_count' => $deletedCount,
                'deleted_uuids' => $existing,
                'actor_role' => $actor->platform_role,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'deleted_count' => $deletedCount,
            'deleted_uuids' => $existing,
        ];
    }

    /**
     * @param  list<string>  $ids
     * @return array<string, mixed>
     */
    public function replayWebhooks(PlatformUser $actor, string $kind, array $ids, ?string $ipAddress): array
    {
        $normalizedKind = strtoupper(trim($kind));
        $uniqueIds = array_values(array_unique(array_map('strval', $ids)));
        $conn = DB::connection('pgsql_super_admin');
        $table = $normalizedKind === 'CHANNEL' ? 'channel_webhook_events' : 'payment_webhook_events';

        $replayed = [];
        $skippedProcessed = [];
        $missing = [];

        foreach ($uniqueIds as $id) {
            $lock = Cache::lock("platform:webhook:replay:{$normalizedKind}:{$id}", 30);
            if (! $lock->get()) {
                continue;
            }

            try {
                $row = $conn->table($table)->where('id', $id)->first(['id', 'status']);
                if ($row === null) {
                    $missing[] = $id;

                    continue;
                }

                if (strtoupper((string) $row->status) === 'PROCESSED') {
                    $skippedProcessed[] = $id;

                    continue;
                }

                $conn->table($table)
                    ->where('id', $id)
                    ->where('status', '!=', 'PROCESSED')
                    ->update([
                        'status' => 'RECEIVED',
                        'failure_reason' => null,
                        'processed_at' => null,
                    ]);

                if ($normalizedKind === 'CHANNEL') {
                    ProcessChannelWebhookJob::dispatch($id);
                } else {
                    ProcessXenditWebhookJob::dispatch($id);
                }

                $replayed[] = $id;
            } finally {
                $lock->release();
            }
        }

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_WEBHOOKS_REPLAYED',
            targetType: $table,
            auditMetadata: [
                'kind' => $normalizedKind,
                'replayed_count' => count($replayed),
                'replayed_ids' => $replayed,
                'skipped_processed_ids' => $skippedProcessed,
                'missing_ids' => $missing,
                'actor_role' => $actor->platform_role,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'kind' => $normalizedKind,
            'replayed_count' => count($replayed),
            'skipped_processed_count' => count($skippedProcessed),
            'missing_count' => count($missing),
            'replayed_ids' => $replayed,
            'skipped_processed_ids' => $skippedProcessed,
            'missing_ids' => $missing,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function collectQueueDepths(Connection $conn, string $driver): array
    {
        $nowEpoch = now()->timestamp;

        if ($driver === 'database') {
            $rows = $conn->table('jobs')
                ->selectRaw(
                    'queue,
                     COUNT(*) as total_count,
                     COUNT(*) FILTER (WHERE reserved_at IS NOT NULL) as reserved_count,
                     COUNT(*) FILTER (WHERE reserved_at IS NULL AND available_at > ?) as delayed_count,
                     MIN(created_at) as oldest_created_at',
                    [$nowEpoch],
                )
                ->groupBy('queue')
                ->get()
                ->keyBy('queue');

            $queueNames = array_values(array_unique(array_merge(
                self::CANONICAL_QUEUES,
                $rows->keys()->map(static fn (mixed $k): string => (string) $k)->all(),
            )));

            return array_map(static function (string $queue) use ($rows): array {
                $row = $rows->get($queue);

                return [
                    'queue' => $queue,
                    'pending_count' => $row ? (int) $row->total_count : 0,
                    'reserved_count' => $row ? (int) $row->reserved_count : 0,
                    'delayed_count' => $row ? (int) $row->delayed_count : 0,
                    'oldest_pending_at' => ($row && $row->oldest_created_at !== null)
                        ? Carbon::createFromTimestamp((int) $row->oldest_created_at)->toIso8601String()
                        : null,
                ];
            }, $queueNames);
        }

        return array_map(static function (string $queue): array {
            $size = 0;
            try {
                $size = Queue::size($queue);
            } catch (Throwable) {
                $size = 0;
            }

            return [
                'queue' => $queue,
                'pending_count' => $size,
                'reserved_count' => 0,
                'delayed_count' => 0,
                'oldest_pending_at' => null,
            ];
        }, self::CANONICAL_QUEUES);
    }

    private function summarizeException(string $rawException): string
    {
        $firstLine = strtok(trim($rawException), "\n") ?: 'Job failed.';
        $sanitized = JobFailureSanitizer::sanitize(new \RuntimeException($firstLine));

        return mb_substr($sanitized, 0, 300);
    }

    /**
     * @return list<string>
     */
    private function resolvePaymentWebhookStatuses(string $filter): array
    {
        if ($filter === 'ALL_NON_PROCESSED') {
            return ['RECEIVED', 'FAILED', 'UNMATCHED_TENANT', 'IGNORED'];
        }

        if ($filter === 'FAILED_ONLY' || $filter === '') {
            return ['FAILED', 'UNMATCHED_TENANT', 'RECEIVED'];
        }

        return in_array($filter, ['RECEIVED', 'FAILED', 'UNMATCHED_TENANT', 'IGNORED', 'PROCESSED'], true)
            ? [$filter]
            : ['FAILED', 'UNMATCHED_TENANT', 'RECEIVED'];
    }

    /**
     * @return list<string>
     */
    private function resolveChannelWebhookStatuses(string $filter): array
    {
        if ($filter === 'ALL_NON_PROCESSED') {
            return ['RECEIVED', 'FAILED', 'UNMATCHED_SHOP', 'IGNORED'];
        }

        if ($filter === 'FAILED_ONLY' || $filter === '') {
            return ['FAILED', 'UNMATCHED_SHOP', 'RECEIVED'];
        }

        return in_array($filter, ['RECEIVED', 'FAILED', 'UNMATCHED_SHOP', 'IGNORED', 'PROCESSED'], true)
            ? [$filter]
            : ['FAILED', 'UNMATCHED_SHOP', 'RECEIVED'];
    }
}
