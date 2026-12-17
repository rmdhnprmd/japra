<?php

declare(strict_types=1);

namespace App\DTO\Payment;

final readonly class CreateDisbursementDTO
{
    /**
     * @param  list<string>  $emailTo
     */
    public function __construct(
        public string $externalId,
        public string $bankCode,
        public string $accountNumber,
        public string $accountHolderName,
        public float $amount,
        public string $description,
        public string $idempotencyKey,
        public array $emailTo = [],
    ) {}
}
