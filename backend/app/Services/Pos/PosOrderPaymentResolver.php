<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Models\PosPaymentChannel;
use App\Services\Accounting\SystemCoaCatalog;
use Symfony\Component\Uid\Uuid;

/**
 * Resolves split-tender or single-tender POS order payment lines against configured
 * `pos_payment_channels`, determining target Bank/Clearing COA, card_type, and MDR amount.
 */
final class PosOrderPaymentResolver
{
    /**
     * @param  array<string, mixed>  $orderMeta
     * @return array{
     *   order_payment_method: string,
     *   payments: list<array<string, mixed>>
     * }
     */
    public function resolve(string $tenantId, string $branchId, array $orderMeta): array
    {
        $totalAmount = round(max(0.0, (float) ($orderMeta['total_amount'] ?? 0)), 4);
        $feeAmount = round(max(0.0, (float) ($orderMeta['fee_amount'] ?? 0)), 4);
        $rawPayments = is_array($orderMeta['payments'] ?? null) ? $orderMeta['payments'] : [];

        if ($rawPayments === []) {
            $method = $this->normalizeMethod((string) ($orderMeta['payment_method'] ?? 'CASH'));
            $rawPayments = [[
                'pos_payment_channel_id' => $orderMeta['pos_payment_channel_id'] ?? null,
                'payment_method' => $method === 'SPLIT' ? 'CASH' : $method,
                'card_type' => $orderMeta['card_type'] ?? null,
                'amount' => $totalAmount,
                'tendered_amount' => $orderMeta['tendered_amount'] ?? null,
                'change_amount' => $orderMeta['change_amount'] ?? 0.0,
                'approval_code' => $orderMeta['approval_code'] ?? null,
                'rrn' => $orderMeta['rrn'] ?? null,
                'last4' => $orderMeta['last4'] ?? null,
                'reference_code' => $orderMeta['reference_code'] ?? null,
                'mdr_rate_pct' => $orderMeta['mdr_rate_pct'] ?? null,
            ]];
        }

        $activeChannels = PosPaymentChannel::query()
            ->with('clearingCoa:id,code,name')
            ->where('tenant_id', $tenantId)
            ->where(static function ($q) use ($branchId): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
            })
            ->orderByRaw('CASE WHEN branch_id IS NOT NULL THEN 0 ELSE 1 END')
            ->orderBy('sort_order')
            ->get();

        $channelsById = $activeChannels->keyBy('id');

        $resolved = [];
        $paymentCount = count($rawPayments);

        foreach ($rawPayments as $idx => $raw) {
            if (! is_array($raw)) {
                continue;
            }

            $amount = round(max(0.0, (float) ($raw['amount'] ?? 0)), 4);
            if ($amount <= 0.0 && $totalAmount > 0.0) {
                continue;
            }

            $method = $this->normalizeMethod((string) ($raw['payment_method'] ?? 'CASH'));
            if ($method === 'SPLIT') {
                $method = 'CASH';
            }

            $channelId = isset($raw['pos_payment_channel_id']) && is_string($raw['pos_payment_channel_id']) && Uuid::isValid($raw['pos_payment_channel_id'])
                ? $raw['pos_payment_channel_id']
                : null;

            /** @var ?PosPaymentChannel $channel */
            $channel = $channelId !== null ? $channelsById->get($channelId) : null;
            if (! $channel instanceof PosPaymentChannel) {
                $channel = $activeChannels->first(
                    static fn (PosPaymentChannel $c): bool => $c->is_active && $c->payment_method === $method,
                );
            }

            $cardType = isset($raw['card_type']) && is_string($raw['card_type']) && trim($raw['card_type']) !== ''
                ? strtoupper(trim($raw['card_type']))
                : ($channel?->card_type ?? $this->defaultCardType($method));

            $mdrRatePct = isset($raw['mdr_rate_pct']) && $raw['mdr_rate_pct'] !== null && $raw['mdr_rate_pct'] !== ''
                ? round(max(0.0, (float) $raw['mdr_rate_pct']), 4)
                : (float) ($channel?->mdr_rate_pct ?? 0.0);

            $isGatewayPrebooked = $paymentCount === 1 && $idx === 0 && $feeAmount > 0.0001 && $method === 'QRIS';
            $mdrAmount = $isGatewayPrebooked
                ? $feeAmount
                : (isset($raw['mdr_amount']) && is_numeric($raw['mdr_amount'])
                    ? round(max(0.0, (float) $raw['mdr_amount']), 4)
                    : round($amount * ($mdrRatePct / 100.0), 4));

            if ($isGatewayPrebooked && $amount > 0.0) {
                $mdrRatePct = round(($feeAmount / $amount) * 100.0, 4);
            }

            $clearingCoaId = $channel?->clearing_coa_id;
            $clearingCoaCode = $channel?->clearingCoa?->code ?? $this->fallbackCoaCode($method);

            $resolved[] = [
                'pos_payment_channel_id' => $channel?->id,
                'channel_name' => $channel?->name ?? $method,
                'payment_method' => $method,
                'card_type' => $cardType,
                'amount' => $amount,
                'tendered_amount' => isset($raw['tendered_amount']) && is_numeric($raw['tendered_amount'])
                    ? round((float) $raw['tendered_amount'], 4)
                    : null,
                'change_amount' => isset($raw['change_amount']) && is_numeric($raw['change_amount'])
                    ? round(max(0.0, (float) $raw['change_amount']), 4)
                    : 0.0,
                'mdr_rate_pct' => $mdrRatePct,
                'mdr_amount' => $mdrAmount,
                'is_mdr_booked_at_sale' => $isGatewayPrebooked,
                'approval_code' => $this->trimOrNull($raw['approval_code'] ?? null, 64),
                'rrn' => $this->trimOrNull($raw['rrn'] ?? null, 64),
                'last4' => $this->trimOrNull($raw['last4'] ?? null, 4),
                'reference_code' => $this->trimOrNull($raw['reference_code'] ?? null, 120),
                'clearing_coa_id' => $clearingCoaId,
                'clearing_coa_code' => $clearingCoaCode,
            ];
        }

        $orderPaymentMethod = count($resolved) > 1
            ? 'SPLIT'
            : ($resolved[0]['payment_method'] ?? $this->normalizeMethod((string) ($orderMeta['payment_method'] ?? 'CASH')));

        return [
            'order_payment_method' => $orderPaymentMethod,
            'payments' => $resolved,
        ];
    }

    public function normalizeMethod(string $rawMethod): string
    {
        return match (strtoupper(trim($rawMethod))) {
            'CASH', 'QRIS', 'CARD', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'EWALLET', 'SPLIT' => strtoupper(trim($rawMethod)),
            'DEBIT' => 'DEBIT_CARD',
            'CREDIT' => 'CREDIT_CARD',
            'BANK_TRANSFER' => 'TRANSFER',
            default => 'CASH',
        };
    }

    public function fallbackCoaCode(string $method): string
    {
        return match ($method) {
            'CASH' => SystemCoaCatalog::CASH,
            'TRANSFER' => SystemCoaCatalog::BANK,
            default => SystemCoaCatalog::XENDIT_CLEARING,
        };
    }

    private function defaultCardType(string $method): string
    {
        return match ($method) {
            'DEBIT_CARD' => 'DEBIT',
            'CREDIT_CARD', 'CARD' => 'CREDIT',
            'QRIS' => 'QRIS',
            'TRANSFER' => 'TRANSFER',
            'EWALLET' => 'EWALLET',
            default => 'CASH',
        };
    }

    private function trimOrNull(mixed $value, int $maxLength): ?string
    {
        if (! is_scalar($value)) {
            return null;
        }
        $trimmed = trim((string) $value);

        return $trimmed !== '' ? mb_substr($trimmed, 0, $maxLength) : null;
    }
}
