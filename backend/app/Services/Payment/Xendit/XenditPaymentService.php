<?php

declare(strict_types=1);

namespace App\Services\Payment\Xendit;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\DTO\Payment\CreateDisbursementDTO;
use App\DTO\Payment\CreateInvoiceDTO;
use App\DTO\Payment\CreateQrisDTO;
use App\DTO\Payment\DisbursementResultDTO;
use App\DTO\Payment\PaymentResultDTO;
use App\Enums\PaymentStatus;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;

/**
 * Production Xendit xenPlatform Payment Gateway Adapter (Tech 09 §2, §3, §6).
 */
final class XenditPaymentService implements PaymentGatewayInterface
{
    public function __construct(
        private readonly string $secretKey,
        private readonly string $baseUrl = 'https://api.xendit.co',
    ) {}

    public function createDisbursement(CreateDisbursementDTO $dto, ?string $subAccountId = null): DisbursementResultDTO
    {
        if (trim($this->secretKey) === '') {
            throw new \RuntimeException('XENDIT_SECRET_KEY must be configured for Xendit Disbursements API.');
        }

        $payload = [
            'external_id' => $dto->externalId,
            'bank_code' => strtoupper(trim($dto->bankCode)),
            'account_holder_name' => trim($dto->accountHolderName),
            'account_number' => preg_replace('/[\s-]+/', '', trim($dto->accountNumber)) ?? trim($dto->accountNumber),
            'amount' => (int) round($dto->amount),
            'description' => substr(trim($dto->description), 0, 255),
        ];

        $emails = array_values(array_filter(array_map('trim', $dto->emailTo), static fn (string $email): bool => $email !== ''));
        if ($emails !== []) {
            $payload['email_to'] = $emails;
        }

        try {
            $response = $this->client($subAccountId)
                ->withHeaders([
                    'X-IDEMPOTENCY-KEY' => $dto->idempotencyKey,
                ])
                ->post('/disbursements', $payload);
        } catch (ConnectionException $e) {
            return new DisbursementResultDTO(
                providerId: '',
                externalId: $dto->externalId,
                transferStatus: 'PENDING',
                providerStatus: 'DISPATCH_RETRY_PENDING',
                failureCode: 'GATEWAY_CONNECTION_TIMEOUT',
                failureReason: 'Transient connection error calling Xendit Disbursements API; safe to retry or reconcile via webhook.',
                rawResponse: [],
            );
        }

        $data = $response->json();
        $raw = is_array($data) ? $data : [];

        if ($response->successful()) {
            $providerStatus = strtoupper((string) ($raw['status'] ?? 'PENDING'));

            return new DisbursementResultDTO(
                providerId: (string) ($raw['id'] ?? ''),
                externalId: (string) ($raw['external_id'] ?? $dto->externalId),
                transferStatus: $this->mapDisbursementStatus($providerStatus),
                providerStatus: $providerStatus,
                failureCode: isset($raw['failure_code']) ? (string) $raw['failure_code'] : null,
                failureReason: isset($raw['failure_reason'])
                    ? (string) $raw['failure_reason']
                    : (isset($raw['message']) ? (string) $raw['message'] : null),
                rawResponse: $raw,
            );
        }

        $statusCode = $response->status();
        if ($statusCode >= 400 && $statusCode < 500 && $statusCode !== 429) {
            return new DisbursementResultDTO(
                providerId: isset($raw['id']) ? (string) $raw['id'] : '',
                externalId: $dto->externalId,
                transferStatus: 'FAILED',
                providerStatus: 'REJECTED',
                failureCode: (string) ($raw['error_code'] ?? "HTTP_{$statusCode}"),
                failureReason: (string) ($raw['message'] ?? 'Xendit rejected the disbursement request.'),
                rawResponse: $raw,
            );
        }

        return new DisbursementResultDTO(
            providerId: isset($raw['id']) ? (string) $raw['id'] : '',
            externalId: $dto->externalId,
            transferStatus: 'PENDING',
            providerStatus: 'DISPATCH_RETRY_PENDING',
            failureCode: (string) ($raw['error_code'] ?? "HTTP_{$statusCode}"),
            failureReason: (string) ($raw['message'] ?? 'Xendit temporarily unavailable; safe to retry or await webhook.'),
            rawResponse: $raw,
        );
    }

    public function createInvoice(CreateInvoiceDTO $dto, ?string $subAccountId = null): PaymentResultDTO
    {
        $payload = [
            'external_id' => $dto->externalId,
            'amount' => $dto->amount,
            'payer_email' => $dto->payerEmail,
            'description' => $dto->description,
            'invoice_duration' => $dto->invoiceDurationSeconds,
            'currency' => 'IDR',
        ];

        if ($dto->successRedirectUrl !== null && $dto->successRedirectUrl !== '') {
            $payload['success_redirect_url'] = $dto->successRedirectUrl;
        }
        if ($dto->failureRedirectUrl !== null && $dto->failureRedirectUrl !== '') {
            $payload['failure_redirect_url'] = $dto->failureRedirectUrl;
        }

        $response = $this->client($subAccountId)
            ->post('/v2/invoices', $payload);

        $response->throw();
        $data = $response->json();

        return new PaymentResultDTO(
            providerId: (string) ($data['id'] ?? ''),
            externalId: (string) ($data['external_id'] ?? $dto->externalId),
            status: $this->mapStatus((string) ($data['status'] ?? 'PENDING')),
            grossAmount: (float) ($data['amount'] ?? $dto->amount),
            invoiceUrl: isset($data['invoice_url']) ? (string) $data['invoice_url'] : null,
            expiresAt: isset($data['expiry_date']) ? (string) $data['expiry_date'] : null,
            rawResponse: is_array($data) ? $data : [],
        );
    }

    public function createDynamicQris(CreateQrisDTO $dto, ?string $subAccountId = null): PaymentResultDTO
    {
        $expiresAt = now()->addSeconds($dto->ttlSeconds)->toIso8601String();
        $payload = [
            'reference_id' => $dto->externalId,
            'type' => 'DYNAMIC',
            'currency' => 'IDR',
            'amount' => (int) round($dto->amount),
            'expires_at' => $expiresAt,
        ];

        $client = $this->client($subAccountId);
        if ($dto->feeRuleId !== null && $dto->feeRuleId !== '') {
            $client = $client->withHeaders(['with-fee-rule' => $dto->feeRuleId]);
        }

        $response = $client->post('/qr_codes', $payload);
        $response->throw();
        $data = $response->json();

        return new PaymentResultDTO(
            providerId: (string) ($data['id'] ?? ''),
            externalId: (string) ($data['reference_id'] ?? $dto->externalId),
            status: $this->mapStatus((string) ($data['status'] ?? 'ACTIVE')),
            grossAmount: (float) ($data['amount'] ?? $dto->amount),
            feeAmount: round($dto->amount * 0.007, 4),
            qrString: isset($data['qr_string']) ? (string) $data['qr_string'] : null,
            expiresAt: (string) ($data['expires_at'] ?? $expiresAt),
            rawResponse: is_array($data) ? $data : [],
        );
    }

    public function getPaymentStatus(string $externalId, ?string $subAccountId = null): PaymentResultDTO
    {
        $response = $this->client($subAccountId)
            ->get('/qr_codes/'.urlencode($externalId).'/payments');

        $response->throw();
        $data = $response->json();
        $latest = is_array($data['data'] ?? null) && ($data['data'][0] ?? null) ? $data['data'][0] : $data;

        return new PaymentResultDTO(
            providerId: (string) ($latest['id'] ?? $externalId),
            externalId: $externalId,
            status: $this->mapStatus((string) ($latest['status'] ?? 'PENDING')),
            grossAmount: (float) ($latest['amount'] ?? 0),
            rawResponse: is_array($data) ? $data : [],
        );
    }

    public function expirePayment(string $paymentId, ?string $subAccountId = null): bool
    {
        $response = $this->client($subAccountId)
            ->post('/invoices/'.urlencode($paymentId).'/expire!');

        return $response->successful();
    }

    public function refundPayment(
        string $paymentId,
        float $amount,
        string $reason,
        ?string $subAccountId = null,
    ): array {
        $response = $this->client($subAccountId)
            ->post('/refunds', [
                'payment_request_id' => $paymentId,
                'amount' => (int) round($amount),
                'reason' => 'REQUESTED_BY_CUSTOMER',
                'metadata' => ['note' => $reason],
            ]);

        $response->throw();
        $data = $response->json();

        return [
            'refund_id' => (string) ($data['id'] ?? ''),
            'status' => (string) ($data['status'] ?? 'PENDING'),
            'amount' => (float) ($data['amount'] ?? $amount),
            'raw' => is_array($data) ? $data : [],
        ];
    }

    private function client(?string $subAccountId = null): PendingRequest
    {
        $req = Http::baseUrl(rtrim($this->baseUrl, '/'))
            ->withBasicAuth($this->secretKey, '')
            ->acceptJson()
            ->timeout(10);

        if ($subAccountId !== null && $subAccountId !== '') {
            $req = $req->withHeaders(['for-user-id' => $subAccountId]);
        }

        return $req;
    }

    private function mapStatus(string $status): PaymentStatus
    {
        return match (strtoupper($status)) {
            'COMPLETED', 'PAID', 'SETTLED', 'SUCCEEDED' => PaymentStatus::SETTLED,
            'EXPIRED', 'INACTIVE' => PaymentStatus::EXPIRED,
            'FAILED' => PaymentStatus::FAILED,
            default => PaymentStatus::PENDING,
        };
    }

    /**
     * @return 'PENDING'|'DISBURSED'|'FAILED'
     */
    private function mapDisbursementStatus(string $status): string
    {
        return match (strtoupper($status)) {
            'COMPLETED', 'SUCCEEDED', 'SETTLED', 'DISBURSED' => 'DISBURSED',
            'FAILED', 'REJECTED', 'CANCELLED', 'REVERSED' => 'FAILED',
            default => 'PENDING',
        };
    }
}
