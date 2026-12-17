<?php

declare(strict_types=1);

namespace App\Contracts\Payment;

use App\DTO\Payment\CreateDisbursementDTO;
use App\DTO\Payment\CreateInvoiceDTO;
use App\DTO\Payment\CreateQrisDTO;
use App\DTO\Payment\DisbursementResultDTO;
use App\DTO\Payment\PaymentResultDTO;

interface PaymentGatewayInterface
{
    public function createDisbursement(CreateDisbursementDTO $dto, ?string $subAccountId = null): DisbursementResultDTO;

    public function createInvoice(CreateInvoiceDTO $dto, ?string $subAccountId = null): PaymentResultDTO;

    public function createDynamicQris(CreateQrisDTO $dto, ?string $subAccountId = null): PaymentResultDTO;

    public function getPaymentStatus(string $externalId, ?string $subAccountId = null): PaymentResultDTO;

    public function expirePayment(string $paymentId, ?string $subAccountId = null): bool;

    /**
     * @return array{refund_id: string, status: string, amount: float, raw: array<string, mixed>}
     */
    public function refundPayment(
        string $paymentId,
        float $amount,
        string $reason,
        ?string $subAccountId = null,
    ): array;
}
