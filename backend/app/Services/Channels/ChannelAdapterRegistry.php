<?php

declare(strict_types=1);

namespace App\Services\Channels;

use App\Contracts\Channels\MarketplaceChannelInterface;
use InvalidArgumentException;

final class ChannelAdapterRegistry
{
    /** @var array<string, MarketplaceChannelInterface> */
    private array $adapters = [];

    public function __construct(
        ShopeeAdapter $shopee,
        TokopediaAdapter $tokopedia,
        TikTokShopAdapter $tiktok,
    ) {
        $this->register($shopee);
        $this->register($tokopedia);
        $this->register($tiktok);
    }

    public function register(MarketplaceChannelInterface $adapter): void
    {
        $this->adapters[strtoupper($adapter->provider())] = $adapter;
    }

    public function resolve(string $provider): MarketplaceChannelInterface
    {
        $normalized = strtoupper(str_replace('-', '_', trim($provider)));

        if (! isset($this->adapters[$normalized])) {
            throw new InvalidArgumentException("Unsupported sales channel provider: {$provider}");
        }

        return $this->adapters[$normalized];
    }

    public function secretFor(string $provider): string
    {
        $normalized = strtolower(str_replace('-', '_', trim($provider)));

        return (string) config("services.channels.{$normalized}.webhook_secret", '');
    }
}
