<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Enums\PaymentStatus;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Models\PaymentTransaction;
use App\Models\PaymentWebhookEvent;
use App\Models\PosOrder;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Re-queries pending dynamic QRIS checkout intents from the payment gateway and serializes
 * checkout intent payloads.
 */
final class PosQrisIntentStatusChecker
{
    public function __construct(
        private readonly PaymentGatewayInterface $gateway,
    ) {}

    /**
     * Checks current intent status and re-queries payment gateway if still PENDING.
     *
     * @return array<string, mixed>|null
     */
    public function checkIntentStatus(Tenant $tenant, string $intentId): ?array
    {
        $tx = PaymentTransaction::query()
            ->where('tenant_id', $tenant->id)
            ->where('reference_type', 'POS_CHECKOUT_INTENT')
            ->where(static function ($q) use ($intentId): void {
                $q->where('reference_id', $intentId)->orWhere('id', $intentId);
            })
            ->first();

        if (! $tx instanceof PaymentTransaction) {
            return null;
        }

        if ($tx->status === 'PENDING') {
            $payCfg = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
            $live = $this->gateway->getPaymentStatus($tx->xendit_external_id, $payCfg?->xendit_sub_account_id);

            if ($live->status === PaymentStatus::SETTLED) {
                $event = PaymentWebhookEvent::on('pgsql_write')->create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'provider' => 'XENDIT',
                    'event_id' => 'requery-'.$tx->xendit_external_id.'-'.now()->timestamp,
                    'event_type' => 'qr.payment',
                    'resolved_tenant_id' => $tenant->id,
                    'payload' => [
                        'id' => $tx->xendit_id,
                        'external_id' => $tx->xendit_external_id,
                        'status' => 'SETTLED',
                        'fee_amount' => (float) $tx->fee_amount,
                    ],
                    'status' => 'RECEIVED',
                ]);

                DB::afterCommit(static function () use ($event): void {
                    ProcessXenditWebhookJob::dispatch($event->id);
                });
            } elseif ($tx->expires_at !== null && $tx->expires_at->isPast()) {
                $tx->forceFill(['status' => 'EXPIRED'])->save();
            }
        }

        $tx = $tx->fresh();

        return $this->serializeIntent($tx);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeIntent(PaymentTransaction $tx): array
    {
        $order = $tx->pos_order_id !== null
            ? PosOrder::query()->where('tenant_id', $tx->tenant_id)->find($tx->pos_order_id)
            : null;

        return [
            'intent_id' => $tx->reference_id,
            'payment_transaction_id' => $tx->id,
            'xendit_id' => $tx->xendit_id,
            'xendit_external_id' => $tx->xendit_external_id,
            'status' => $tx->status,
            'gross_amount' => (float) $tx->gross_amount,
            'fee_amount' => (float) $tx->fee_amount,
            'net_amount' => (float) $tx->net_amount,
            'qr_string' => $tx->qr_string,
            'expires_at' => $tx->expires_at?->toIso8601String(),
            'paid_at' => $tx->paid_at?->toIso8601String(),
            'pos_order_id' => $tx->pos_order_id,
            'receipt_number' => $order?->receipt_number ?? ($tx->checkout_snapshot['receipt_number'] ?? null),
            'conflict_detected' => (bool) $tx->conflict_detected,
        ];
    }
}
