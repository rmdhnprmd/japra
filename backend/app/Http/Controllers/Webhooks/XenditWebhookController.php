<?php

declare(strict_types=1);

namespace App\Http\Controllers\Webhooks;

use App\Http\Controllers\Controller;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Models\PaymentWebhookEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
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
        return $this->handleWebhook($request, 'qr.payment', false);
    }

    public function receiveDisbursement(Request $request): JsonResponse
    {
        return $this->handleWebhook($request, 'disbursement.updated', true);
    }

    private function handleWebhook(Request $request, string $defaultEventType, bool $scopeEventByStatus): JsonResponse
    {
        $expectedToken = (string) config('services.xendit.callback_token', '');
        $providedToken = (string) $request->header('X-CALLBACK-TOKEN', '');

        if (app()->environment('production') && trim($expectedToken) === '') {
            Log::error('webhook.xendit.missing_production_token', ['provider' => 'XENDIT']);

            return response()->json([
                'error' => 'XENDIT_WEBHOOK_MISCONFIGURED',
                'message' => 'XENDIT_CALLBACK_TOKEN must be configured in production.',
            ], Response::HTTP_INTERNAL_SERVER_ERROR);
        }

        if ($expectedToken === '' || $providedToken === '' || ! hash_equals($expectedToken, $providedToken)) {
            Log::warning('webhook.xendit.invalid_token', [
                'provider' => 'XENDIT',
                'has_token' => $providedToken !== '',
            ]);

            return response()->json([
                'error' => 'INVALID_WEBHOOK_TOKEN',
                'message' => 'Missing or invalid X-CALLBACK-TOKEN webhook signature.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $signatureHeader = trim((string) $request->header('X-Webhook-Signature', ''));
        if ($signatureHeader !== '') {
            $computedSig = hash_hmac('sha256', (string) $request->getContent(), $expectedToken);
            if (! hash_equals($computedSig, $signatureHeader)) {
                return response()->json([
                    'error' => 'INVALID_WEBHOOK_SIGNATURE',
                    'message' => 'Invalid X-Webhook-Signature HMAC digest.',
                ], Response::HTTP_UNAUTHORIZED);
            }
        }

        $payload = $request->all();
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : $payload;

        $explicitEventId = $payload['webhook_id'] ?? $payload['event_id'] ?? null;
        if (is_string($explicitEventId) && trim($explicitEventId) !== '') {
            $eventId = trim($explicitEventId);
        } else {
            $baseId = (string) (
                $payload['id']
                ?? $data['id']
                ?? $data['external_id']
                ?? $payload['external_id']
                ?? Uuid::v7()->toRfc4122()
            );
            $status = strtoupper(trim((string) ($data['status'] ?? $payload['status'] ?? '')));
            $eventId = ($scopeEventByStatus && $status !== '')
                ? trim($baseId).':'.$status
                : trim($baseId);
        }

        $eventType = trim((string) ($payload['event'] ?? $payload['event_type'] ?? $defaultEventType));

        $existing = PaymentWebhookEvent::on('pgsql_write')
            ->where('provider', 'XENDIT')
            ->where('event_id', $eventId)
            ->first();

        if ($existing instanceof PaymentWebhookEvent) {
            Log::info('webhook.xendit.duplicate_ignored', [
                'provider' => 'XENDIT',
                'webhook_event_id' => $existing->id,
                'event_id' => $existing->event_id,
            ]);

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

        Log::info('webhook.xendit.accepted', [
            'provider' => 'XENDIT',
            'webhook_event_id' => $event->id,
            'event_id' => $event->event_id,
            'event_type' => $eventType,
        ]);

        return response()->json([
            'status' => 'accepted',
            'webhook_event_id' => $event->id,
            'event_id' => $event->event_id,
        ], Response::HTTP_ACCEPTED);
    }
}
