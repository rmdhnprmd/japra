<?php

declare(strict_types=1);

namespace App\Http\Controllers\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Models\PaymentWebhookEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Global non-RLS Durable Webhook Receiver for Xendit QRIS/Invoice/Disbursement callbacks.
 * Validates `X-CALLBACK-TOKEN` BEFORE writing to `payment_webhook_events` and dispatching async job.
 */
final class XenditWebhookController extends Controller
{
    public function receive(Request $request): JsonResponse
    {
        $expectedToken = (string) config('services.xendit.callback_token', '');
        $providedToken = (string) $request->header('X-CALLBACK-TOKEN', '');

        if ($expectedToken === '' || $providedToken === '' || ! hash_equals($expectedToken, $providedToken)) {
            return response()->json([
                'error' => 'INVALID_WEBHOOK_TOKEN',
                'message' => 'Missing or invalid X-CALLBACK-TOKEN webhook signature.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $payload = $request->all();
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : $payload;

        $rawEventId = $payload['id']
            ?? $data['id']
            ?? $data['external_id']
            ?? $payload['external_id']
            ?? Uuid::v7()->toRfc4122();
        $eventId = trim((string) $rawEventId);
        $eventType = trim((string) ($payload['event'] ?? $payload['event_type'] ?? 'qr.payment'));

        $existing = PaymentWebhookEvent::on('pgsql_write')
            ->where('provider', 'XENDIT')
            ->where('event_id', $eventId)
            ->first();

        if ($existing instanceof PaymentWebhookEvent) {
            return response()->json([
                'status' => 'duplicate_ignored',
                'webhook_event_id' => $existing->id,
                'event_id' => $existing->event_id,
            ], Response::HTTP_OK);
        }

        $event = PaymentWebhookEvent::on('pgsql_write')->create([
            'id' => Uuid::v7()->toRfc4122(),
            'provider' => 'XENDIT',
            'event_id' => $eventId,
            'event_type' => $eventType,
            'payload' => $payload,
            'status' => 'RECEIVED',
        ]);

        ProcessXenditWebhookJob::dispatch($event->id);

        return response()->json([
            'status' => 'accepted',
            'webhook_event_id' => $event->id,
            'event_id' => $event->event_id,
        ], Response::HTTP_ACCEPTED);
    }
}
