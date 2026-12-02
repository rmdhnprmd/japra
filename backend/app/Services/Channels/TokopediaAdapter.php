<?php

declare(strict_types=1);

namespace App\Services\Channels;

final class TokopediaAdapter extends AbstractHmacChannelAdapter
{
    public function provider(): string
    {
        return 'TOKOPEDIA';
    }

    protected function signatureHeader(): string
    {
        return 'X-Tokopedia-Signature';
    }
}
