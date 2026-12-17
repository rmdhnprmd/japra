<?php

declare(strict_types=1);

namespace App\Services\Payment\Mock;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\DTO\Payment\CreateDisbursementDTO;
use App\DTO\Payment\CreateInvoiceDTO;
use App\DTO\Payment\CreateQrisDTO;
use App\DTO\Payment\DisbursementResultDTO;
use App\DTO\Payment\PaymentResultDTO;
use App\Enums\PaymentStatus;
use Symfony\Component\Uid\Uuid;

/**
 * Deterministic in-memory/mock Xendit Payment Gateway adapter for local dev & Pest testing.
 * Produces valid EMVCo-formatted dynamic QRIS payloads without external HTTP calls.
 */
final class FakePaymentService implements PaymentGatewayInterface
{
    /** @var array<string, PaymentResultDTO> */
    private array $store = [];

    public function createDisbursement(CreateDisbursementDTO $dto, ?string $subAccountId = null): DisbursementResultDTO
    {
        if (app()->environment('production')) {
            throw new \RuntimeException('FakePaymentService::createDisbursement is forbidden in production.');
        }

        $id = 'disb_local_'.substr(str_replace('-', '', Uuid::v7()->toRfc4122()), 0, 16);

        return new DisbursementResultDTO(
            providerId: $id,
            externalId: $dto->externalId,
            transferStatus: 'DISBURSED',
            providerStatus: 'COMPLETED',
            rawResponse: [
                'id' => $id,
                'external_id' => $dto->externalId,
                'amount' => (int) round($dto->amount),
                'bank_code' => strtoupper($dto->bankCode),
                'status' => 'COMPLETED',
                'for_user_id' => $subAccountId,
            ],
        );
    }

    public function createInvoice(CreateInvoiceDTO $dto, ?string $subAccountId = null): PaymentResultDTO
    {
        $id = 'inv_fake_'.substr(str_replace('-', '', Uuid::v7()->toRfc4122()), 0, 16);
        $expiresAt = now()->addSeconds($dto->invoiceDurationSeconds)->toIso8601String();

        $result = new PaymentResultDTO(
            providerId: $id,
            externalId: $dto->externalId,
            status: PaymentStatus::PENDING,
            grossAmount: $dto->amount,
            feeAmount: round($dto->amount * 0.007, 4),
            invoiceUrl: "https://checkout-staging.japra.test/invoices/{$id}",
            expiresAt: $expiresAt,
            rawResponse: [
                'id' => $id,
                'external_id' => $dto->externalId,
                'for_user_id' => $subAccountId,
                'success_redirect_url' => $dto->successRedirectUrl,
                'failure_redirect_url' => $dto->failureRedirectUrl,
                'status' => 'PENDING',
            ],
        );

        $this->store[$dto->externalId] = $result;

        return $result;
    }

    public function createDynamicQris(CreateQrisDTO $dto, ?string $subAccountId = null): PaymentResultDTO
    {
        $id = 'qr_fake_'.substr(str_replace('-', '', Uuid::v7()->toRfc4122()), 0, 16);
        $amountInt = (string) ((int) round($dto->amount));
        $expiresAt = now()->addSeconds($dto->ttlSeconds)->toIso8601String();

        // Standard EMVCo QRIS structural payload (Merchant Presented Mode)
        $qrString = $this->buildEmvcoQrisPayload($dto->externalId, $amountInt);

        $result = new PaymentResultDTO(
            providerId: $id,
            externalId: $dto->externalId,
            status: PaymentStatus::PENDING,
            grossAmount: $dto->amount,
            feeAmount: round($dto->amount * 0.007, 4),
            qrString: $qrString,
            expiresAt: $expiresAt,
            rawResponse: [
                'id' => $id,
                'external_id' => $dto->externalId,
                'for_user_id' => $subAccountId,
                'fee_rule_id' => $dto->feeRuleId,
                'type' => 'DYNAMIC',
                'channel_code' => 'ID_QRIS',
                'qr_string' => $qrString,
                'status' => 'ACTIVE',
                'expires_at' => $expiresAt,
            ],
        );

        $this->store[$dto->externalId] = $result;

        return $result;
    }

    public function getPaymentStatus(string $externalId, ?string $subAccountId = null): PaymentResultDTO
    {
        if (isset($this->store[$externalId])) {
            return $this->store[$externalId];
        }

        return new PaymentResultDTO(
            providerId: 'qr_lookup_'.substr(sha1($externalId), 0, 12),
            externalId: $externalId,
            status: PaymentStatus::PENDING,
            grossAmount: 0.0,
            rawResponse: ['external_id' => $externalId, 'status' => 'PENDING'],
        );
    }

    public function expirePayment(string $paymentId, ?string $subAccountId = null): bool
    {
        foreach ($this->store as $extId => $item) {
            if ($item->providerId === $paymentId) {
                $this->store[$extId] = new PaymentResultDTO(
                    providerId: $item->providerId,
                    externalId: $item->externalId,
                    status: PaymentStatus::EXPIRED,
                    grossAmount: $item->grossAmount,
                    feeAmount: $item->feeAmount,
                    qrString: $item->qrString,
                    expiresAt: $item->expiresAt,
                    rawResponse: ['status' => 'EXPIRED'],
                );

                return true;
            }
        }

        return true;
    }

    public function refundPayment(
        string $paymentId,
        float $amount,
        string $reason,
        ?string $subAccountId = null,
    ): array {
        $refundId = 'rfd_fake_'.substr(str_replace('-', '', Uuid::v7()->toRfc4122()), 0, 16);

        return [
            'refund_id' => $refundId,
            'status' => 'SUCCEEDED',
            'amount' => $amount,
            'raw' => [
                'id' => $refundId,
                'payment_id' => $paymentId,
                'amount' => $amount,
                'reason' => $reason,
                'for_user_id' => $subAccountId,
                'status' => 'SUCCEEDED',
            ],
        ];
    }

    /**
     * Allows tests to simulate gateway settlement before webhook / status re-query.
     */
    public function forceStatus(string $externalId, PaymentStatus $status, ?float $feeAmount = null): void
    {
        $existing = $this->store[$externalId] ?? null;
        if ($existing === null) {
            return;
        }

        $this->store[$externalId] = new PaymentResultDTO(
            providerId: $existing->providerId,
            externalId: $existing->externalId,
            status: $status,
            grossAmount: $existing->grossAmount,
            feeAmount: $feeAmount ?? $existing->feeAmount,
            qrString: $existing->qrString,
            invoiceUrl: $existing->invoiceUrl,
            expiresAt: $existing->expiresAt,
            rawResponse: array_merge($existing->rawResponse, ['status' => $status->value]),
        );
    }

    private function buildEmvcoQrisPayload(string $externalId, string $amountInt): string
    {
        $tlv = static fn (string $tag, string $val): string => $tag.str_pad((string) strlen($val), 2, '0', STR_PAD_LEFT).$val;
        $merchantAcc = $tlv('00', 'ID.CO.JAPRA.QRIS').$tlv('01', '9360099900012345678');
        $refShort = substr(preg_replace('/[^A-Za-z0-9]/', '', $externalId) ?? 'JPRPOS', 0, 20);
        $additional = $tlv('01', $refShort);

        $body = $tlv('00', '01')
            .$tlv('01', '12')
            .$tlv('26', $merchantAcc)
            .$tlv('52', '5411')
            .$tlv('53', '360')
            .$tlv('54', $amountInt)
            .$tlv('58', 'ID')
            .$tlv('59', 'JAPRA ERP POS')
            .$tlv('60', 'JAKARTA')
            .$tlv('62', $additional)
            .'6304';

        $crc = strtoupper(str_pad(dechex($this->crc16Ccitt($body)), 4, '0', STR_PAD_LEFT));

        return $body.$crc;
    }

    private function crc16Ccitt(string $data): int
    {
        $crc = 0xFFFF;
        $len = strlen($data);
        for ($i = 0; $i < $len; $i++) {
            $crc ^= ord($data[$i]) << 8;
            for ($j = 0; $j < 8; $j++) {
                $crc = ($crc & 0x8000) !== 0 ? (($crc << 1) ^ 0x1021) & 0xFFFF : ($crc << 1) & 0xFFFF;
            }
        }

        return $crc;
    }
}
