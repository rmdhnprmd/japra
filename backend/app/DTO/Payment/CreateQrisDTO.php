<?php

declare(strict_types=1);

namespace App\DTO\Payment;

final readonly class CreateQrisDTO
{
    public function __construct(
        public string $externalId,
        public float $amount,
        public int $ttlSeconds = 180,
        public ?string $feeRuleId = null,
    ) {}
}
