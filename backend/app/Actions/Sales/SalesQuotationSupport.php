<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\WhatsappPhoneNormalizer;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared validation guards, date/timezone helpers, and outbound share message builders for Sales Quotations.
 */
final class SalesQuotationSupport
{
    /** @var list<string> */
    public const array SHAREABLE_STATUSES = ['DRAFT', 'SENT', 'ACCEPTED'];

    /** @var list<string> */
    public const array PUBLIC_PDF_STATUSES = ['SENT', 'ACCEPTED'];

    /** @var list<string> */
    public const array TERMINAL_STATUSES = ['CANCELLED', 'REJECTED', 'EXPIRED'];

    /** @var array<string, list<string>> */
    public const array ALLOWED_STATUS_TRANSITIONS = [
        'DRAFT' => ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'],
        'SENT' => ['SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'],
        'ACCEPTED' => ['ACCEPTED', 'REJECTED', 'EXPIRED'],
    ];

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public static function fail(int $status, string $error, string $message): array
    {
        return [
            'ok' => false,
            'status' => $status,
            'error' => $error,
            'message' => $message,
        ];
    }

    public static function resolveBusinessTimezone(Tenant $tenant, ?Branch $branch): string
    {
        return A4PdfHelper::resolveWorkspaceTimezone($branch?->timezone, $tenant->default_timezone);
    }

    public static function resolveBusinessToday(Tenant $tenant, ?Branch $branch): string
    {
        return now(self::resolveBusinessTimezone($tenant, $branch))->toDateString();
    }

    public static function isValidUntilInPast(mixed $validUntil, Tenant $tenant, ?Branch $branch): bool
    {
        if (! is_string($validUntil) && ! $validUntil instanceof CarbonInterface) {
            return false;
        }

        $timezone = self::resolveBusinessTimezone($tenant, $branch);
        $validUntilDate = $validUntil instanceof CarbonInterface
            ? $validUntil->toDateString()
            : Carbon::parse($validUntil, $timezone)->toDateString();

        return $validUntilDate < self::resolveBusinessToday($tenant, $branch);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    public static function guardUpdatableQuotation(?SalesQuotation $lockedSq, array $data, Tenant $tenant): ?array
    {
        if (! $lockedSq instanceof SalesQuotation) {
            return self::fail(Response::HTTP_NOT_FOUND, 'QUOTATION_NOT_FOUND', 'Sales Quotation not found.');
        }

        if ($lockedSq->converted_sales_order_id !== null) {
            return self::fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'QUOTATION_ALREADY_CONVERTED', 'Converted quotations cannot be modified.');
        }

        if ($lockedSq->status === 'CANCELLED') {
            return self::fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'QUOTATION_CANCELLED', 'Cancelled quotations cannot be modified.');
        }

        if (in_array($lockedSq->status, self::TERMINAL_STATUSES, true)) {
            return self::fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'QUOTATION_TERMINAL_STATUS', "Quotation in status {$lockedSq->status} cannot be modified.");
        }

        if ($lockedSq->status !== 'DRAFT') {
            foreach (['lines', 'valid_until', 'notes'] as $draftOnlyField) {
                if (array_key_exists($draftOnlyField, $data)) {
                    return self::fail(
                        Response::HTTP_UNPROCESSABLE_ENTITY,
                        $draftOnlyField === 'lines' ? 'QUOTATION_LINES_LOCKED' : 'QUOTATION_NOT_EDITABLE',
                        'Quotation details and line items can only be modified while in DRAFT status.',
                    );
                }
            }
        }

        if (array_key_exists('status', $data)) {
            $targetStatus = (string) $data['status'];
            $allowedTargets = self::ALLOWED_STATUS_TRANSITIONS[$lockedSq->status] ?? [];
            if (! in_array($targetStatus, $allowedTargets, true)) {
                return self::fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_QUOTATION_STATUS_TRANSITION',
                    "Cannot transition quotation from {$lockedSq->status} to {$targetStatus}.",
                );
            }
        }

        if (array_key_exists('valid_until', $data) && self::isValidUntilInPast($data['valid_until'], $tenant, $lockedSq->branch)) {
            return self::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'QUOTATION_VALID_UNTIL_IN_PAST',
                'Quotation validity date cannot be earlier than the current business date.',
            );
        }

        return null;
    }

    /** @param  array<string, mixed>  $data */
    public static function resolveRecipientEmail(SalesQuotation $sq, array $data): string
    {
        if (isset($data['recipient_email']) && is_string($data['recipient_email']) && trim($data['recipient_email']) !== '') {
            return trim($data['recipient_email']);
        }

        return trim((string) ($sq->customer?->contact_email ?? ''));
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, phone: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    public static function resolveWhatsappPhone(SalesQuotation $sq, array $data): array
    {
        $providedPhone = isset($data['recipient_phone']) && is_string($data['recipient_phone'])
            ? trim($data['recipient_phone'])
            : '';
        $rawPhone = $providedPhone !== ''
            ? $providedPhone
            : trim((string) ($sq->customer?->phone_number ?? ''));

        if ($rawPhone === '') {
            return ['ok' => true, 'phone' => null];
        }

        $normalized = WhatsappPhoneNormalizer::normalize($rawPhone);
        if ($normalized === null) {
            return self::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'INVALID_WHATSAPP_PHONE',
                'Format nomor WhatsApp tidak valid. Gunakan format seperti 0812... atau +62812....',
            );
        }

        return ['ok' => true, 'phone' => $normalized];
    }

    /** @param  array<string, mixed>  $data */
    public static function normalizeCustomMessage(array $data): ?string
    {
        if (isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== '') {
            return trim($data['custom_message']);
        }

        return null;
    }

    public static function buildWhatsappShareMessage(
        Tenant $tenant,
        SalesQuotation $sq,
        string $signedPdfUrl,
        Carbon $expiresAt,
        ?string $customMessage,
    ): string {
        $company = $tenant->display_name ?: $tenant->legal_name ?: 'JapraERP';
        $sender = implode(' - ', array_filter([$company, $sq->branch?->name]));
        $customerName = $sq->customer?->name ?? 'Pelanggan';
        $totalFormatted = 'Rp '.number_format((float) $sq->total_amount, 0, ',', '.');
        $timezone = self::resolveBusinessTimezone($tenant, $sq->branch);
        $expiresLabel = $expiresAt->copy()->timezone($timezone)->format('d M Y');

        $parts = [
            "Halo *{$customerName}*,",
            "Berikut penawaran harga resmi (Sales Quotation) dari *{$sender}*:",
            '',
            "No. Penawaran: *{$sq->quotation_number}*",
            "Total Penawaran: *{$totalFormatted}*",
        ];

        if ($sq->valid_until) {
            $parts[] = 'Berlaku Hingga: '.$sq->valid_until->format('d M Y');
        }

        $parts[] = '';
        $parts[] = "Unduh / Lihat PDF Penawaran Resmi (berlaku s.d. {$expiresLabel}):";
        $parts[] = $signedPdfUrl;

        if ($customMessage !== null) {
            $parts[] = '';
            $parts[] = $customMessage;
        }

        $parts[] = '';
        $parts[] = 'Silakan hubungi kami jika ada pertanyaan atau konfirmasi pemesanan. Terima kasih.';

        return implode("\n", $parts);
    }
}
