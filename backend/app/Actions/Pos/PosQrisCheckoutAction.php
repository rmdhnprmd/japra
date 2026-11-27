<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\DTO\Payment\CreateQrisDTO;
use App\Enums\PaymentStatus;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PaymentWebhookEvent;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Pos\PosStockAndLedgerHelper;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Append-Only Dynamic QRIS Checkout Intents (`POST /api/pos/checkout-intents/qris`)
 * and Live Status Re-Query (`GET /api/pos/checkout-intents/{intentId}`) for `QRIS_NETWORK_UNVERIFIED` recovery.
 */
final class PosQrisCheckoutAction
{
    public function __construct(
        private readonly PaymentGatewayInterface $gateway,
        private readonly PosStockAndLedgerHelper $helper,
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, intent: array<string, mixed>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function createQrisIntent(
        Tenant $tenant,
        Branch $branch,
        PosDevice $device,
        User $actor,
        array $data,
    ): array {
        $shift = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->find((string) $data['pos_shift_id']);

        if (! $shift instanceof PosShift) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'OPEN_SHIFT_REQUIRED',
                'message' => 'An active OPEN POS shift on this device is required before generating a QRIS payment.',
            ];
        }

        if ($shift->is_cover_shift && $shift->cover_shift_expires_at !== null && $shift->cover_shift_expires_at->isPast()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::COVER_SHIFT_EXPIRED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.cover_shift_expired',
                    userMessage: 'Cover Shift 12-hour timer has expired. Close Register before creating new sales.',
                    nextStepActor: 'BRANCH_MANAGER',
                ),
            ];
        }

        $resolvedLines = [];
        $calcLines = [];

        foreach ((array) $data['lines'] as $rawLine) {
            $res = $this->helper->resolveProductAndUom($tenant->id, (array) $rawLine);
            if (! $res['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => $res['error_code'],
                    'message' => $res['reason'],
                ];
            }

            $qty = (float) $rawLine['qty'];
            // Always derive price and tax rate from authoritative server catalog (prevent client price tampering).
            $unitPrice = $this->helper->resolveCatalogUnitPrice($branch, $res['product'], $res['uom_name'], $res['conversion']);
            $taxRate = $this->helper->resolveEffectiveTaxRate($branch, $res['product']);
            $lineDisc = max(0.0, min(round($qty * $unitPrice), round((float) ($rawLine['discount_amount'] ?? 0))));
            $lineTotal = max(0.0, round($qty * $unitPrice - $lineDisc, 4));

            $calcLines[] = [
                'qty' => $qty,
                'unit_price' => $unitPrice,
                'tax_rate' => $taxRate,
                'discount_amount' => $lineDisc,
            ];

            $lineNote = isset($rawLine['note']) && is_string($rawLine['note']) && trim($rawLine['note']) !== ''
                ? mb_substr(trim($rawLine['note']), 0, 160)
                : null;

            $resolvedLines[] = [
                'product_id' => $res['product']->id,
                'sku' => $res['product']->sku,
                'uom_name' => $res['uom_name'],
                'qty' => $qty,
                'unit_price_snapshot' => $unitPrice,
                'tax_rate_snapshot' => $taxRate,
                'discount_amount' => $lineDisc,
                'line_total' => $lineTotal,
                'note' => $lineNote,
            ];
        }

        $rawOrderType = strtoupper(trim((string) ($data['order_type'] ?? 'DIRECT')));
        $orderType = in_array($rawOrderType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawOrderType : 'DIRECT';
        $rawOrderLabel = isset($data['order_label']) && is_string($data['order_label']) ? trim($data['order_label']) : '';
        $orderLabel = $rawOrderLabel !== '' ? mb_substr($rawOrderLabel, 0, 60) : null;

        $computed = $this->helper->computeOrderTotals($branch, $calcLines, (float) ($data['discount_amount'] ?? 0));
        $subtotal = $computed['subtotal_amount'];
        $discountAmount = $computed['discount_amount'];
        $serviceCharge = $computed['service_charge_amount'];
        $taxAmount = $computed['tax_amount'];
        $grossAmount = $computed['total_amount'];

        if ($grossAmount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_ORDER_TOTAL',
                'message' => 'Total pembayaran QRIS harus lebih besar dari Rp 0.',
            ];
        }

        $intentUuid = (string) ($data['client_generated_uuid'] ?? Uuid::v7()->toRfc4122());

        $existing = PaymentTransaction::query()
            ->where('tenant_id', $tenant->id)
            ->where('reference_type', 'POS_CHECKOUT_INTENT')
            ->where('reference_id', $intentUuid)
            ->first();

        if ($existing instanceof PaymentTransaction) {
            return [
                'ok' => true,
                'intent' => $this->serializeIntent($existing),
            ];
        }

        $payCfg = TenantPaymentConfig::query()->where('tenant_id', $tenant->id)->first();
        $externalId = "jpr-qris-{$intentUuid}";

        $gatewayResult = $this->gateway->createDynamicQris(
            new CreateQrisDTO(
                externalId: $externalId,
                amount: $grossAmount,
                ttlSeconds: 180,
                feeRuleId: $payCfg?->split_fee_rule_id,
            ),
            $payCfg?->xendit_sub_account_id,
        );

        $receiptNo = $this->numberGenerator->next($tenant->id, 'pos_orders', 'receipt_number', 'POS');

        $tx = PaymentTransaction::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'device_id' => $device->id,
            'reference_type' => 'POS_CHECKOUT_INTENT',
            'reference_id' => $intentUuid,
            'client_generated_uuid' => $intentUuid,
            'xendit_id' => $gatewayResult->providerId,
            'xendit_external_id' => $gatewayResult->externalId,
            'payment_method' => 'QRIS',
            'gross_amount' => number_format($grossAmount, 4, '.', ''),
            'fee_amount' => number_format($gatewayResult->feeAmount, 4, '.', ''),
            'net_amount' => number_format(max(0.0, $grossAmount - $gatewayResult->feeAmount), 4, '.', ''),
            'status' => $gatewayResult->status->value,
            'qr_string' => $gatewayResult->qrString,
            'expires_at' => $gatewayResult->expiresAt ?? now()->addSeconds(180),
            'checkout_snapshot' => [
                'branch_id' => $branch->id,
                'device_id' => $device->id,
                'pos_shift_id' => $shift->id,
                'cashier_user_id' => $actor->id,
                'customer_id' => $data['customer_id'] ?? null,
                'order_type' => $orderType,
                'order_label' => $orderLabel,
                'receipt_number' => $receiptNo,
                'subtotal_amount' => round($subtotal, 4),
                'discount_amount' => $discountAmount,
                'tax_amount' => $taxAmount,
                'service_charge_amount' => $serviceCharge,
                'total_amount' => $grossAmount,
                'lines' => $resolvedLines,
            ],
            'raw_response' => $gatewayResult->rawResponse,
        ]);

        return [
            'ok' => true,
            'intent' => $this->serializeIntent($tx),
        ];
    }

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
                    \App\Jobs\Payment\ProcessXenditWebhookJob::dispatch($event->id);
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
