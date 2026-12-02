<?php

declare(strict_types=1);

namespace App\Http\Controllers\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Services\Channels\ChannelAdapterRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Global non-RLS Durable Webhook Receiver for Shopee / Tokopedia / TikTok Shop (Tech 11 §1 & §2.1).
 * Verifies HMAC signature BEFORE inserting into `channel_webhook_events` and dispatching Horizon worker.
 */
final class ChannelWebhookController extends Controller
{
    public function __construct(
        private readonly ChannelAdapterRegistry $registry,
    ) {}

    public function receive(Request $request, string $provider): JsonResponse
    {
        try {
            $adapter = $this->registry->resolve($provider);
        } catch (InvalidArgumentException) {
            return response()->json([
                'error' => 'UNSUPPORTED_CHANNEL_PROVIDER',
                'message' => 'Supported providers are shopee, tokopedia, and tiktok_shop.',
            ], Response::HTTP_BAD_REQUEST);
        }

        $rawBody = (string) $request->getContent();
        $secret = $this->registry->secretFor($adapter->provider());

        if (! $adapter->verifyWebhookSignature($rawBody, $request->headers->all(), $secret)) {
            return response()->json([
                'error' => 'INVALID_CHANNEL_SIGNATURE',
                'message' => 'Missing or invalid marketplace HMAC webhook signature.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $payload = $request->all();
        $normalized = $adapter->normalizeWebhookEvent($payload);
        $eventId = $normalized['event_id'] !== '' ? $normalized['event_id'] : Uuid::v7()->toRfc4122();
        $shopId = $normalized['external_shop_id'];

        $existing = DB::connection('pgsql_write')
            ->table('channel_webhook_events')
            ->where('provider', $adapter->provider())
            ->where('event_id', $eventId)
            ->first(['id', 'event_id']);

        if ($existing !== null) {
            return response()->json([
                'status' => 'duplicate_ignored',
                'webhook_event_id' => $existing->id,
                'event_id' => $existing->event_id,
            ], Response::HTTP_OK);
        }

        $webhookEventId = Uuid::v7()->toRfc4122();
        DB::connection('pgsql_write')->table('channel_webhook_events')->insert([
            'id' => $webhookEventId,
            'provider' => $adapter->provider(),
            'event_id' => $eventId,
            'external_shop_id' => $shopId !== '' ? $shopId : 'UNKNOWN_SHOP',
            'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
            'status' => 'RECEIVED',
            'created_at' => now(),
        ]);

        ProcessChannelWebhookJob::dispatch($webhookEventId);

        return response()->json([
            'status' => 'accepted',
            'provider' => $adapter->provider(),
            'webhook_event_id' => $webhookEventId,
            'event_id' => $eventId,
        ], Response::HTTP_OK);
    }
}
