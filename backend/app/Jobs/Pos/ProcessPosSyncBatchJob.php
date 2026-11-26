<?php

declare(strict_types=1);

namespace App\Jobs\Pos;

use App\Models\PosSyncInbox;
use App\Services\Auth\TenantSessionService;
use App\Services\Pos\IngestPosOrderService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

final class ProcessPosSyncBatchJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public readonly string $tenantId,
        public readonly string $inboxId,
    ) {
        $this->afterCommit();
        $this->onQueue('pos-sync');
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
        });
    }
}
