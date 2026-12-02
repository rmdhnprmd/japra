<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Contracts\Channels\MarketplaceChannelInterface;

/**
 * Shared HMAC-SHA256 verification and canonical webhook normalization for marketplace adapters.
 */
abstract class AbstractHmacChannelAdapter implements MarketplaceChannelInterface
{
    abstract protected function signatureHeader(): string;

    public function verifyWebhookSignature(string $rawBody, array $headers, string $secret): bool
    {
        if ($secret === '') {
            return false;
        }

        $headerName = strtolower($this->signatureHeader());
        $provided = '';

        foreach ($headers as $key => $value) {
            if (strtolower((string) $key) === $headerName) {
                $provided = is_array($value) ? (string) ($value[0] ?? '') : (string) $value;
                break;
            }
        }

        $provided = trim($provided);
        if ($provided === '') {
            return false;
        }

        $expected = hash_hmac('sha256', $rawBody, $secret);

        return hash_equals($expected, $provided);
    }

    public function normalizeWebhookEvent(array $payload): array
    {
        $data = is_array($payload['data'] ?? null) ? $payload['data'] : $payload;

        $rawItems = is_array($data['items'] ?? null) ? $data['items'] : [];
        $items = [];
        foreach ($rawItems as $item) {
            if (! is_array($item)) {
                continue;
            }
            $sku = trim((string) ($item['external_sku_id'] ?? $item['sku_id'] ?? $item['item_sku'] ?? ''));
            if ($sku === '') {
                continue;
            }
            $variant = isset($item['external_variant_id']) && $item['external_variant_id'] !== ''
                ? (string) $item['external_variant_id']
                : (isset($item['model_id']) && $item['model_id'] !== '' ? (string) $item['model_id'] : null);

            $items[] = [
                'external_sku_id' => $sku,
                'external_variant_id' => $variant,
                'qty' => max(0.0, (float) ($item['qty'] ?? $item['quantity'] ?? 1)),
            ];
        }

        $gross = round((float) ($data['gross_amount'] ?? $data['total_amount'] ?? 0), 4);
        $fee = round((float) ($data['marketplace_fee_amount'] ?? $data['commission_fee'] ?? 0), 4);
        $net = isset($data['net_settlement_amount'])
            ? round((float) $data['net_settlement_amount'], 4)
            : round(max(0.0, $gross - $fee), 4);

        return [
            'event_id' => trim((string) ($payload['event_id'] ?? $data['event_id'] ?? $payload['id'] ?? '')),
            'event_type' => strtoupper(trim((string) ($payload['event_type'] ?? $payload['event'] ?? 'ORDER_PAID'))),
            'external_shop_id' => trim((string) ($payload['shop_id'] ?? $data['shop_id'] ?? $payload['external_shop_id'] ?? '')),
            'external_order_id' => isset($data['external_order_id']) || isset($data['order_sn']) || isset($data['order_id'])
                ? trim((string) ($data['external_order_id'] ?? $data['order_sn'] ?? $data['order_id']))
                : null,
            'settlement_id' => isset($data['settlement_id']) && $data['settlement_id'] !== ''
                ? trim((string) $data['settlement_id'])
                : null,
            'gross_amount' => $gross,
            'marketplace_fee_amount' => $fee,
            'net_settlement_amount' => $net,
            'tracking_number' => isset($data['tracking_number']) && $data['tracking_number'] !== ''
                ? trim((string) $data['tracking_number'])
                : null,
            'items' => $items,
        ];
    }

    public function pushStock(
        string $externalShopId,
        string $externalSkuId,
        ?string $externalVariantId,
        int $publishableQty,
        array $tokens,
    ): array {
        return [
            'ok' => true,
            'provider' => $this->provider(),
            'external_shop_id' => $externalShopId,
            'external_sku_id' => $externalSkuId,
            'external_variant_id' => $externalVariantId,
            'pushed_qty' => max(0, $publishableQty),
        ];
    }
}
