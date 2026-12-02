<?php

declare(strict_types=1);

namespace App\Contracts\Channels;

/**
 * Marketplace Sales Channel adapter contract (Shopee, Tokopedia, TikTok Shop, Fake) — Tech 11 §1.1.
 */
interface MarketplaceChannelInterface
{
    /**
     * Canonical provider code: SHOPEE | TOKOPEDIA | TIKTOK_SHOP.
     */
    public function provider(): string;

    /**
     * Verifies marketplace HMAC webhook signature before writing to durable inbox.
     *
     * @param  array<string, list<string>|string>  $headers
     */
    public function verifyWebhookSignature(string $rawBody, array $headers, string $secret): bool;

    /**
     * Normalizes provider-specific webhook payload into canonical event structure.
     *
     * @param  array<string, mixed>  $payload
     * @return array{
     *     event_id: string,
     *     event_type: string,
     *     external_shop_id: string,
     *     external_order_id: ?string,
     *     settlement_id: ?string,
     *     gross_amount: float,
     *     marketplace_fee_amount: float,
     *     net_settlement_amount: float,
     *     tracking_number: ?string,
     *     items: list<array{external_sku_id: string, external_variant_id: ?string, qty: float}>
     * }
     */
    public function normalizeWebhookEvent(array $payload): array;

    /**
     * Publishes buffer-adjusted available stock quantity to the marketplace.
     *
     * @param  array<string, mixed>  $tokens
     * @return array{ok: bool, provider: string, external_shop_id: string, external_sku_id: string, external_variant_id: ?string, pushed_qty: int}
     */
    public function pushStock(
        string $externalShopId,
        string $externalSkuId,
        ?string $externalVariantId,
        int $publishableQty,
        array $tokens,
    ): array;
}
