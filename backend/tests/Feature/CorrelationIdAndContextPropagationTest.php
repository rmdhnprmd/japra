<?php

declare(strict_types=1);

use App\Http\Middleware\CorrelationIdMiddleware;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\Jobs\SyncJob;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Symfony\Component\Uid\Uuid;

final class CorrelationProbeJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public static ?string $capturedRequestId = null;

    public static ?string $capturedTenantId = null;

    public function handle(): void
    {
        self::$capturedRequestId = Context::get('request_id');
        self::$capturedTenantId = Context::get('tenant_id');
    }
}

beforeEach(function (): void {
    Context::flush();
    CorrelationProbeJob::$capturedRequestId = null;
    CorrelationProbeJob::$capturedTenantId = null;
});

it('generates or preserves sanitized X-Request-Id header and propagates Context into queued jobs (L2-OBS-02)', function (): void {
    // 1. Generates valid UUID when header is missing
    $generatedResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/health');

    $generatedResp->assertOk();
    $generatedId = $generatedResp->headers->get(CorrelationIdMiddleware::HEADER_NAME);
    expect($generatedId)->not->toBeNull()
        ->and(Uuid::isValid((string) $generatedId))->toBeTrue();

    // 2. Preserves valid incoming X-Request-Id header
    $incomingId = 'req-trace-abc-12345';
    $preservedResp = $this->withHeaders([
        'Host' => 'app.japra.com',
        CorrelationIdMiddleware::HEADER_NAME => $incomingId,
    ])->getJson('https://app.japra.com/api/health');

    $preservedResp->assertOk()
        ->assertHeader(CorrelationIdMiddleware::HEADER_NAME, $incomingId);

    // 3. Rejects unsafe/malformed incoming X-Request-Id and regenerates a clean UUID
    $unsafeResp = $this->withHeaders([
        'Host' => 'app.japra.com',
        CorrelationIdMiddleware::HEADER_NAME => "bad header\r\n<script>",
    ])->getJson('https://app.japra.com/api/health');

    $unsafeResp->assertOk();
    $sanitizedId = $unsafeResp->headers->get(CorrelationIdMiddleware::HEADER_NAME);
    expect($sanitizedId)->not->toBeNull()
        ->and(Uuid::isValid((string) $sanitizedId))->toBeTrue();

    // 4. Context::add(['request_id', 'tenant_id']) dehydrates into queue job payload and hydrates on JobProcessing
    Context::flush();
    Context::add([
        'request_id' => 'req-queue-999',
        'tenant_id' => 'tenant-queue-888',
    ]);

    $capturedPayloads = [];
    Queue::createPayloadUsing(static function ($connection, $queue, $payload) use (&$capturedPayloads): array {
        $capturedPayloads[] = $payload;

        return $payload;
    });

    $syncQueue = app('queue')->connection('sync');
    $rawPayload = json_encode([
        'uuid' => Uuid::v7()->toRfc4122(),
        'displayName' => CorrelationProbeJob::class,
        'job' => 'Illuminate\\Queue\\CallQueuedHandler@call',
        'data' => [
            'commandName' => CorrelationProbeJob::class,
            'command' => serialize(new CorrelationProbeJob),
        ],
        'illuminate:log:context' => Context::dehydrate(),
    ], JSON_THROW_ON_ERROR);

    // Simulate worker process starting with empty Context before JobProcessing event fires
    Context::flush();
    expect(Context::get('request_id'))->toBeNull();

    $syncJob = new SyncJob(app(), $rawPayload, 'sync', 'default');
    Event::dispatch(new JobProcessing('sync', $syncJob));
    (new CorrelationProbeJob)->handle();

    expect(CorrelationProbeJob::$capturedRequestId)->toBe('req-queue-999')
        ->and(CorrelationProbeJob::$capturedTenantId)->toBe('tenant-queue-888');
});
