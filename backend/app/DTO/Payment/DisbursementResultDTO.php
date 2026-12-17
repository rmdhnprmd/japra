<?php

declare(strict_types=1);

namespace App\DTO\Payment;

final readonly class DisbursementResultDTO
{
    /**
     * @param  'PENDING'|'DISBURSED'|'FAILED'  $transferStatus
     * @param  array<string, mixed>  $rawResponse
     */
    public function __construct(
        public string $providerId,
        public string $externalId,
        public string $transferStatus,
        public string $providerStatus,
        public ?string $failureCode = null,
        public ?string $failureReason = null,
        public array $rawResponse = [],
    ) {}
}
