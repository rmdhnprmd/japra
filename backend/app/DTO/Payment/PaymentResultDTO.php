<?php

declare(strict_types=1);

namespace App\DTO\Payment;

use App\Enums\PaymentStatus;

final readonly class PaymentResultDTO
{
    /**
     * @param  array<string, mixed>  $rawResponse
     */
    public function __construct(
        public string $providerId,
        public string $externalId,
        public PaymentStatus $status,
        public float $grossAmount,
        public float $feeAmount = 0.0,
        public ?string $qrString = null,
        public ?string $invoiceUrl = null,
        public ?string $expiresAt = null,
        public array $rawResponse = [],
    ) {}
}
