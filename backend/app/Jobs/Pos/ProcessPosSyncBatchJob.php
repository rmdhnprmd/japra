<?php

declare(strict_types=1);

namespace App\Jobs\Pos;

use App\Models\PosSyncInbox;
use App\Services\Auth\TenantSessionService;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Pos\IngestPosOrderService;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ProcessPosSyncBatchJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [10, 30, 60, 180, 600];

    public int $timeout = 120;

    public int $maxExceptions = 5;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $inboxId,
    ) {
        $this->afterCommit();
        $this->onQueue('pos-sync');
    }

    public function failed(?Throwable $exception): void
    {
        $sanitized = JobFailureSanitizer::sanitize($exception, 'POS offline sync batch exhausted retries.');
        $branchId = null;

        try {
            app(TenantSessionService::class)->runAsTenant($this->tenantId, function () use ($sanitized, &$branchId): void {
                $inbox = PosSyncInbox::query()
                    ->where('tenant_id', $this->tenantId)
                    ->find($this->inboxId);

                if ($inbox instanceof PosSyncInbox) {
                    $branchId = (string) $inbox->branch_id;
                    if (! in_array($inbox->status, ['COMMITTED', 'RESOLVED'], true)) {
                        $inbox->forceFill([
                            'status' => 'FAILED',
                            'failed_reason' => $sanitized,
                        ])->save();
                    }
                }
            });
        } catch (Throwable) {
            // Never let dead-letter DB cleanup mask the failure log
        }

        try {
            app(TenantSessionService::class)->runAsTenant($this->tenantId, function () use ($branchId): void {
                $notifications = app(NotificationDispatcher::class);
                $recipients = $branchId !== null && $branchId !== ''
                    ? array_values(array_unique(array_merge(
                        $notifications->branchManagerUserIds($this->tenantId, $branchId),
                        $notifications->tenantAdminUserIds($this->tenantId),
                    )))
                    : $notifications->tenantAdminUserIds($this->tenantId);

                if ($recipients !== []) {
                    $shortId = substr($this->inboxId, 0, 8);
                    $notifications->notifyUsers($this->tenantId, $recipients, [
                        'category' => 'POS_SYNC',
                        'severity' => 'DANGER',
                        'title' => "Sinkronisasi Batch POS Gagal (#{$shortId})",
                        'body' => 'Batch sinkronisasi POS gagal diproses setelah 5 percobaan dan memerlukan peninjauan.',
                        'branch_id' => $branchId,
                        'action_url' => '/pos',
                        'target_type' => 'pos_sync_inbox',
                        'target_id' => $this->inboxId,
                        'metadata' => [
                            'scope' => NotificationDispatcher::SCOPE_ROLE,
                            'dead_letter' => true,
                        ],
                    ]);
                }
            });
        } catch (Throwable) {
            // Notification failure must never throw inside failed()
        }

        Log::error('ProcessPosSyncBatchJob exhausted retries (dead-letter)', JobFailureSanitizer::safeContext($exception, [
            'tenant_id' => $this->tenantId,
            'inbox_id' => $this->inboxId,
            'branch_id' => $branchId,
        ]));
    }

    public function handle(TenantSessionService $tenantSession, IngestPosOrderService $ingester): void
    {
        $tenantSession->runAsTenant($this->tenantId, function () use ($ingester): void {
            $inbox = PosSyncInbox::query()
                ->where('tenant_id', $this->tenantId)
                ->lockForUpdate()
                ->find($this->inboxId);

            if (! $inbox instanceof PosSyncInbox) {
                return;
            }

            if (in_array($inbox->status, ['COMMITTED', 'RESOLVED'], true)) {
                return;
            }

            $ingester->processInboxBatch($inbox);

            Log::info('pos.sync.batch_processed', [
                'tenant_id' => $this->tenantId,
                'branch_id' => $inbox->branch_id,
                'batch_id' => $this->inboxId,
                'status' => $inbox->fresh()?->status,
            ]);
        });
    }
}
