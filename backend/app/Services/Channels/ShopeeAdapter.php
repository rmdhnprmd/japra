<?php

declare(strict_types=1);

namespace App\Services\Channels;

final class ShopeeAdapter extends AbstractHmacChannelAdapter
{
    public function provider(): string
    {
        return 'SHOPEE';
    }

    protected function signatureHeader(): string
    {
        return 'X-Shopee-Signature';
    }
}
