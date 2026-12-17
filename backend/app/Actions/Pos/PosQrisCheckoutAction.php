<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Data\StructuredBlockPayload;
use App\DTO\Payment\CreateQrisDTO;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PaymentTransaction;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\TenantPaymentConfig;
use App\Models\User;
use App\Services\Shared\DocumentNumberGenerator;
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
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly PosQrisIntentLineResolver $lineResolver,
        private readonly PosQrisIntentStatusChecker $statusChecker,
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

        $resolved = $this->lineResolver->resolveAndComputeTotals($tenant, $branch, $data);
        if (! $resolved['ok']) {
            return $resolved;
        }

        $netPayable = $resolved['total_amount'];
        $grossAmount = isset($data['qris_amount']) && is_numeric($data['qris_amount'])
            ? min($netPayable, round(max(0.0, (float) $data['qris_amount']), 4))
            : $netPayable;
        if ($grossAmount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_ORDER_TOTAL',
                'message' => 'Nominal pembayaran QRIS harus lebih besar dari Rp 0.',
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
                'intent' => $this->statusChecker->serializeIntent($existing),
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
                'order_type' => $resolved['order_type'],
                'order_label' => $resolved['order_label'],
                'receipt_number' => $receiptNo,
                'subtotal_amount' => round($resolved['subtotal_amount'], 4),
                'discount_amount' => $resolved['discount_amount'],
                'tax_amount' => $resolved['tax_amount'],
                'service_charge_amount' => $resolved['service_charge_amount'],
                'total_amount' => $netPayable,
                'qris_amount' => $grossAmount,
                'qris_channel_id' => $data['qris_channel_id'] ?? null,
                'payments' => is_array($data['payments'] ?? null) ? $data['payments'] : [],
                'voucher_code' => $resolved['voucher_code'],
                'voucher_discount_amount' => $resolved['voucher_discount_amount'],
                'redeemed_points' => $resolved['redeemed_points'],
                'loyalty_redeem_amount' => $resolved['loyalty_redeem_amount'],
                'gross_for_voucher' => $resolved['gross_for_voucher'],
                'lines' => $resolved['lines'],
            ],
            'raw_response' => $gatewayResult->rawResponse,
        ]);

        return [
            'ok' => true,
            'intent' => $this->statusChecker->serializeIntent($tx),
        ];
    }

    /**
     * Checks current intent status and re-queries payment gateway if still PENDING.
     *
     * @return array<string, mixed>|null
     */
    public function checkIntentStatus(Tenant $tenant, string $intentId): ?array
    {
        return $this->statusChecker->checkIntentStatus($tenant, $intentId);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeIntent(PaymentTransaction $tx): array
    {
        return $this->statusChecker->serializeIntent($tx);
    }
}
