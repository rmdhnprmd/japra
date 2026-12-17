<?php

declare(strict_types=1);

namespace App\Http\Controllers\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Services\Channels\ChannelAdapterRegistry;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Global non-RLS Durable Webhook Receiver for Shopee / Tokopedia / TikTok Shop (Tech 11 §1 & §2.1).
 * Verifies HMAC signature & replay window BEFORE atomically inserting into `channel_webhook_events`.
 */
final class ChannelWebhookController extends Controller
{
    private const REPLAY_WINDOW_SECONDS = 300;

    private const TIMESTAMP_HEADERS = [
        'X-Webhook-Timestamp',
        'X-Shopee-Timestamp',
        'X-Tokopedia-Timestamp',
        'X-TikTok-Timestamp',
    ];

    public function __construct(
        private readonly ChannelAdapterRegistry $registry,
    ) {}

    public function receive(Request $request, string $provider): JsonResponse
    {
        try {
            $adapter = $this->registry->resolve($provider);
        } catch (InvalidArgumentException) {
            Log::warning('webhook.channel.unsupported_provider', [
                'provider' => $provider,
            ]);

            return response()->json([
                'error' => 'UNSUPPORTED_CHANNEL_PROVIDER',
                'message' => 'Supported providers are shopee, tokopedia, and tiktok_shop.',
            ], Response::HTTP_BAD_REQUEST);
        }

        $rawBody = (string) $request->getContent();
        $secret = $this->registry->secretFor($adapter->provider());

        if (! $adapter->verifyWebhookSignature($rawBody, $request->headers->all(), $secret)) {
            Log::warning('webhook.channel.invalid_signature', [
                'provider' => $adapter->provider(),
            ]);

            return response()->json([
                'error' => 'INVALID_CHANNEL_SIGNATURE',
                'message' => 'Missing or invalid marketplace HMAC webhook signature.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $payload = $request->all();
        $timestampError = $this->validateReplayWindow($request, $payload);
        if ($timestampError !== null) {
            return $timestampError;
        }

        $normalized = $adapter->normalizeWebhookEvent($payload);
        $eventId = $normalized['event_id'] !== ''
            ? $normalized['event_id']
            : 'sha256:'.hash('sha256', $rawBody);
        $shopId = $normalized['external_shop_id'];

        $webhookEventId = Uuid::v7()->toRfc4122();
        $inserted = DB::connection('pgsql_write')
            ->table('channel_webhook_events')
            ->insertOrIgnore([
                'id' => $webhookEventId,
                'provider' => $adapter->provider(),
                'event_id' => $eventId,
                'external_shop_id' => $shopId !== '' ? $shopId : 'UNKNOWN_SHOP',
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
                'status' => 'RECEIVED',
                'created_at' => now(),
            ]);

        if ($inserted === 0) {
            $existing = DB::connection('pgsql_write')
                ->table('channel_webhook_events')
                ->where('provider', $adapter->provider())
                ->where('event_id', $eventId)
                ->first(['id', 'event_id']);

            Log::info('webhook.channel.duplicate_ignored', [
                'provider' => $adapter->provider(),
                'webhook_event_id' => $existing?->id,
                'event_id' => $existing?->event_id ?? $eventId,
            ]);

            return response()->json([
                'status' => 'duplicate_ignored',
                'webhook_event_id' => $existing?->id,
                'event_id' => $existing?->event_id ?? $eventId,
            ], Response::HTTP_OK);
        }

        ProcessChannelWebhookJob::dispatch($webhookEventId);

        Log::info('webhook.channel.accepted', [
            'provider' => $adapter->provider(),
            'webhook_event_id' => $webhookEventId,
            'event_id' => $eventId,
        ]);

        return response()->json([
            'status' => 'accepted',
            'provider' => $adapter->provider(),
            'webhook_event_id' => $webhookEventId,
            'event_id' => $eventId,
        ], Response::HTTP_OK);
    }

    /**
     * Rejects stale or far-future webhook timestamps outside the ±300s replay window when provided.
     *
     * @param  array<string, mixed>  $payload
     */
    private function validateReplayWindow(Request $request, array $payload): ?JsonResponse
    {
        $rawTimestamp = null;
        foreach (self::TIMESTAMP_HEADERS as $header) {
            $value = $request->header($header);
            if (is_string($value) && trim($value) !== '') {
                $rawTimestamp = trim($value);
                break;
            }
        }

        if ($rawTimestamp === null && isset($payload['timestamp']) && (is_int($payload['timestamp']) || is_float($payload['timestamp']) || (is_string($payload['timestamp']) && trim($payload['timestamp']) !== ''))) {
            $rawTimestamp = trim((string) $payload['timestamp']);
        }

        if ($rawTimestamp === null) {
            return null;
        }

        $parsedEpoch = $this->parseTimestampToEpoch($rawTimestamp);
        if ($parsedEpoch === null) {
            Log::warning('webhook.channel.invalid_timestamp', [
                'provider' => $request->route('provider'),
            ]);

            return response()->json([
                'error' => 'INVALID_WEBHOOK_TIMESTAMP',
                'message' => 'Malformed marketplace webhook timestamp.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if (abs(now()->getTimestamp() - $parsedEpoch) > self::REPLAY_WINDOW_SECONDS) {
            Log::warning('webhook.channel.timestamp_expired', [
                'provider' => $request->route('provider'),
            ]);

            return response()->json([
                'error' => 'WEBHOOK_TIMESTAMP_EXPIRED',
                'message' => 'Marketplace webhook timestamp is outside the accepted replay window.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        return null;
    }

    private function parseTimestampToEpoch(string $raw): ?int
    {
        if (ctype_digit($raw)) {
            $numeric = (int) $raw;

            return $numeric > 1_000_000_000_000 ? intdiv($numeric, 1000) : $numeric;
        }

        try {
            return CarbonImmutable::parse($raw)->getTimestamp();
        } catch (Throwable) {
            return null;
        }
    }
}
