<?php

declare(strict_types=1);

namespace App\Services\Channels;

final class TikTokShopAdapter extends AbstractHmacChannelAdapter
{
    public function provider(): string
    {
        return 'TIKTOK_SHOP';
    }

    protected function signatureHeader(): string
    {
        return 'X-TikTok-Signature';
    }
}
