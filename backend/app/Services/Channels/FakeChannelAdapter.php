<?php

declare(strict_types=1);

namespace App\Services\Channels;

/**
 * In-memory test double adapter recording pushed stock updates for deterministic Pest verification.
 */
final class FakeChannelAdapter extends AbstractHmacChannelAdapter
{
    /** @var list<array{provider: string, external_shop_id: string, external_sku_id: string, external_variant_id: ?string, pushed_qty: int}> */
    public array $pushedUpdates = [];

    public function __construct(
        private readonly string $providerCode = 'SHOPEE',
    ) {}

    public function provider(): string
    {
        return $this->providerCode;
    }

    protected function signatureHeader(): string
    {
        return match ($this->providerCode) {
            'TOKOPEDIA' => 'X-Tokopedia-Signature',
            'TIKTOK_SHOP' => 'X-TikTok-Signature',
            default => 'X-Shopee-Signature',
        };
    }

    public function pushStock(
        string $externalShopId,
        string $externalSkuId,
        ?string $externalVariantId,
        int $publishableQty,
        array $tokens,
    ): array {
        $result = parent::pushStock($externalShopId, $externalSkuId, $externalVariantId, $publishableQty, $tokens);
        $this->pushedUpdates[] = [
            'provider' => $result['provider'],
            'external_shop_id' => $result['external_shop_id'],
            'external_sku_id' => $result['external_sku_id'],
            'external_variant_id' => $result['external_variant_id'],
            'pushed_qty' => $result['pushed_qty'],
        ];

        return $result;
    }
}
