<?php

declare(strict_types=1);

namespace App\Jobs\Approvals;

use App\Actions\Approvals\ProcessApprovalSlaAction;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ProcessApprovalSlaJob implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $uniqueFor = 300;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [30, 120, 300];

    public int $timeout = 120;

    public int $maxExceptions = 3;

    public function __construct(
        public readonly string $tenantId,
    ) {
        $this->afterCommit();
        $this->onQueue('default');
    }

    public function uniqueId(): string
    {
        return "approval-sla:{$this->tenantId}";
    }

    public function failed(?Throwable $exception): void
    {
        Log::error('ProcessApprovalSlaJob exhausted retries (dead-letter)', JobFailureSanitizer::safeContext($exception, [
            'tenant_id' => $this->tenantId,
        ]));
    }

    public function handle(ProcessApprovalSlaAction $action): void
    {
        $action->executeForTenant($this->tenantId);
    }
}
