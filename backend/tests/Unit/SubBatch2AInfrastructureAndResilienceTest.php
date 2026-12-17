<?php

declare(strict_types=1);

use App\Jobs\Approvals\ProcessApprovalSlaJob;
use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Jobs\Channels\PushChannelStockJob;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Jobs\Pos\ProcessPosSyncBatchJob;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Carbon;

it('configures Reverb, broadcasting, and CORS paths safely for production (L2-INF-01)', function (): void {
    expect(config('broadcasting.connections.reverb.driver'))->toBe('reverb')
        ->and(config('reverb.servers.reverb.scaling.channel'))->toBe('reverb')
        ->and(config('cors.paths'))->toContain('broadcasting/auth');

    $reverbSource = file_get_contents(dirname(__DIR__, 2).'/config/reverb.php');
    expect($reverbSource)->not->toBeFalse()
        ->and($reverbSource)->not->toContain("'allowed_origins' => ['*']");
});

it('hardens all operational Queue Jobs with tries, exponential backoff, timeout, and failed() handlers (L2-INF-02)', function (): void {
    $jobs = [
        ProcessXenditWebhookJob::class,
        ProcessPosSyncBatchJob::class,
        ProcessChannelWebhookJob::class,
        PushChannelStockJob::class,
        ProcessApprovalSlaJob::class,
    ];

    foreach ($jobs as $jobClass) {
        $ref = new ReflectionClass($jobClass);
        expect($ref->hasProperty('tries'))->toBeTrue("{$jobClass} missing \$tries")
            ->and($ref->hasProperty('backoff'))->toBeTrue("{$jobClass} missing \$backoff")
            ->and($ref->hasProperty('timeout'))->toBeTrue("{$jobClass} missing \$timeout")
            ->and($ref->hasMethod('failed'))->toBeTrue("{$jobClass} missing failed() method");

        $defaults = $ref->getDefaultProperties();
        expect($defaults['tries'])->toBeGreaterThanOrEqual(3)
            ->and($defaults['backoff'])->toBeArray()
            ->and(count($defaults['backoff']))->toBeGreaterThanOrEqual(3)
            ->and($defaults['timeout'])->toBeGreaterThanOrEqual(30);
    }
});

it('sanitizes secrets, bearer tokens, emails, and SQL clauses in JobFailureSanitizer (L2-INF-02)', function (): void {
    $raw = new RuntimeException(
        'Failed calling https://api.xendit.co?token=secret_123 with Bearer abc.def.ghi for user@example.com (Connection: pgsql_write, SQL: select * from users)',
    );

    $sanitized = JobFailureSanitizer::sanitize($raw);

    expect($sanitized)->not->toContain('secret_123')
        ->and($sanitized)->not->toContain('abc.def.ghi')
        ->and($sanitized)->not->toContain('user@example.com')
        ->and($sanitized)->not->toContain('select * from users')
        ->and($sanitized)->toContain('[REDACTED]');
});

it('registers production schedules in routes/console.php without inspire placeholder (L2-INF-02)', function (): void {
    $consoleSource = file_get_contents(dirname(__DIR__, 2).'/routes/console.php');
    expect($consoleSource)->not->toBeFalse()
        ->and($consoleSource)->not->toContain('inspire');

    /** @var Schedule $schedule */
    $schedule = app(Schedule::class);
    $commands = array_map(
        static fn ($event): string => (string) $event->command,
        $schedule->events(),
    );

    $joined = implode("\n", $commands);
    expect($joined)->toContain('japra:approvals:process-sla')
        ->and($joined)->toContain('japra:subscriptions:process-lifecycle')
        ->and($joined)->toContain('japra:finance:sync-jisdor')
        ->and($joined)->toContain('japra:maintenance:run-expiry')
        ->and($joined)->toContain('sanctum:prune-expired')
        ->and($joined)->toContain('queue:prune-batches');

    foreach ($schedule->events() as $event) {
        expect($event->withoutOverlapping)->toBeTrue()
            ->and($event->onOneServer)->toBeTrue();
    }
});

it('computes SLA warning and breach thresholds deterministically (L2-APR-01)', function (): void {
    $calc = app(BusinessDaySlaCalculator::class);
    $start = Carbon::parse('2026-12-15T01:00:00Z');
    $due = Carbon::parse('2026-12-16T01:00:00Z'); // 24h window -> 75% is +18h (19:00Z), 4h before is 21:00Z -> 19:00Z earlier

    $thresholds = $calc->computeSlaThresholds($start, $due);

    expect($thresholds['sla_warning_at']->toIso8601String())->toBe('2026-12-15T19:00:00+00:00')
        ->and($thresholds['sla_breach_at']->toIso8601String())->toBe('2026-12-16T01:00:00+00:00');
});
