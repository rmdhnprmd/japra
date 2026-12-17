<?php

declare(strict_types=1);

namespace App\DTO\Payment;

final readonly class CreateInvoiceDTO
{
    public function __construct(
        public string $externalId,
        public float $amount,
        public string $payerEmail,
        public string $description,
        public int $invoiceDurationSeconds = 86400,
        public ?string $successRedirectUrl = null,
        public ?string $failureRedirectUrl = null,
    ) {}
}
