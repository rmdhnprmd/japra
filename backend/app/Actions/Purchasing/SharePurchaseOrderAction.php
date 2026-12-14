<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Mail\PurchaseOrderMail;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\PurchaseOrderPdfGenerator;
use App\Services\Purchasing\WhatsappPhoneNormalizer;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Purchase Order PDF export, supplier email delivery, and WhatsApp share links.
 */
final class SharePurchaseOrderAction
{
    public function __construct(
        private readonly PurchaseOrderPdfGenerator $pdfGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, bytes: string, filename: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function generatePdf(Tenant $tenant, PurchaseOrder $po): array
    {
        if ($po->status === 'CANCELLED') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_CANCELLED',
                'message' => 'Cancelled Purchase Orders cannot be exported as PDF.',
            ];
        }

        return [
            'ok' => true,
            'bytes' => $this->pdfGenerator->generate($tenant, $po),
            'filename' => $po->po_number.'.pdf',
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder, recipient_email: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function sendEmail(
        Tenant $tenant,
        User $actor,
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($po->status, ManagePurchaseOrderAction::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_APPROVED',
                'message' => 'Purchase Order must be approved before emailing the supplier.',
            ];
        }

        $po->loadMissing(['branch', 'supplier', 'creator', 'approver', 'lines.product']);
        $recipient = isset($data['recipient_email']) && is_string($data['recipient_email']) && trim($data['recipient_email']) !== ''
            ? trim($data['recipient_email'])
            : trim((string) ($po->supplier?->contact_email ?? ''));

        if ($recipient === '') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'SUPPLIER_EMAIL_MISSING',
                'message' => 'Supplier email address is not configured. Provide a recipient email or update the supplier profile.',
            ];
        }

        $customMessage = isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== ''
            ? trim($data['custom_message'])
            : null;

        $pdfBytes = $this->pdfGenerator->generate($tenant, $po);
        Mail::to($recipient)->send(new PurchaseOrderMail($tenant, $po, $pdfBytes, $customMessage));

        $sentAt = now();
        DB::transaction(function () use ($tenant, $actor, $po, $recipient, $sentAt, $customMessage, $ipAddress): void {
            $po->forceFill([
                'last_emailed_at' => $sentAt,
                'last_emailed_to' => $recipient,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $po->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_EMAILED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: [
                    'po_number' => $po->po_number,
                    'recipient_email' => $recipient,
                    'sent_at' => $sentAt->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'po' => $po->fresh(['branch', 'supplier', 'creator', 'approver', 'lines.product']),
            'recipient_email' => $recipient,
        ];
    }

    /**
     * Generates a temporary-signed public PDF link and WhatsApp share URL (no paid WhatsApp API required).
     *
     * @param  array<string, mixed>  $data
     * @return array{
     *   ok: true,
     *   po: PurchaseOrder,
     *   signed_pdf_url: string,
     *   expires_at: string,
     *   whatsapp_url: ?string,
     *   message_text: string,
     *   recipient_phone: ?string,
     *   filename: string
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function createWhatsappLink(
        Tenant $tenant,
        User $actor,
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        if (! in_array($po->status, ManagePurchaseOrderAction::SHAREABLE_STATUSES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'PO_NOT_APPROVED',
                'message' => 'Purchase Order must be approved before sharing via WhatsApp.',
            ];
        }

        $po->loadMissing(['branch', 'supplier', 'creator', 'approver', 'lines.product']);

        $providedPhone = isset($data['recipient_phone']) && is_string($data['recipient_phone'])
            ? trim($data['recipient_phone'])
            : '';
        $rawPhone = $providedPhone !== ''
            ? $providedPhone
            : trim((string) ($po->supplier?->phone_number ?? ''));

        $normalizedPhone = null;
        if ($rawPhone !== '') {
            $normalizedPhone = WhatsappPhoneNormalizer::normalize($rawPhone);
            if ($normalizedPhone === null) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_WHATSAPP_PHONE',
                    'message' => 'Format nomor WhatsApp tidak valid. Gunakan format seperti 0812... atau +62812....',
                ];
            }
        }

        $customMessage = isset($data['custom_message']) && is_string($data['custom_message']) && trim($data['custom_message']) !== ''
            ? trim($data['custom_message'])
            : null;

        $expiresInDays = max(1, min(30, (int) ($data['expires_in_days'] ?? 7)));
        $now = now();
        $expiresAt = $now->copy()->addDays($expiresInDays);

        $signedPdfUrl = URL::temporarySignedRoute(
            'public.purchasing.orders.pdf',
            $expiresAt,
            [
                'poId' => $po->id,
                'tenant' => $tenant->id,
            ],
        );

        $messageText = $this->buildWhatsappShareMessage($tenant, $po, $signedPdfUrl, $expiresAt, $customMessage);
        $whatsappUrl = $normalizedPhone !== null
            ? 'https://wa.me/'.$normalizedPhone.'?text='.rawurlencode($messageText)
            : null;

        DB::transaction(function () use ($tenant, $actor, $po, $normalizedPhone, $now, $expiresAt, $customMessage, $ipAddress): void {
            if ($normalizedPhone !== null) {
                $po->forceFill([
                    'last_whatsapp_sent_at' => $now,
                    'last_whatsapp_sent_to' => $normalizedPhone,
                ])->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $po->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_WHATSAPP_LINK_CREATED',
                targetType: 'purchase_order',
                targetId: $po->id,
                auditMetadata: [
                    'po_number' => $po->po_number,
                    'recipient_phone' => $normalizedPhone,
                    'expires_at' => $expiresAt->toIso8601String(),
                    'created_at' => $now->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'po' => $po->fresh(['branch', 'supplier', 'creator', 'approver', 'lines.product']),
            'signed_pdf_url' => $signedPdfUrl,
            'expires_at' => $expiresAt->toIso8601String(),
            'whatsapp_url' => $whatsappUrl,
            'message_text' => $messageText,
            'recipient_phone' => $normalizedPhone,
            'filename' => $po->po_number.'.pdf',
        ];
    }

    private function buildWhatsappShareMessage(
        Tenant $tenant,
        PurchaseOrder $po,
        string $signedPdfUrl,
        Carbon $expiresAt,
        ?string $customMessage,
    ): string {
        $company = $tenant->display_name ?: $tenant->legal_name ?: 'JapraERP';
        $sender = implode(' - ', array_filter([$company, $po->branch?->name]));
        $supplierName = $po->supplier?->name ?? 'Supplier';
        $totalFormatted = 'Rp '.number_format((float) $po->total_amount, 0, ',', '.');
        $timezone = A4PdfHelper::resolveWorkspaceTimezone($po->branch?->timezone, $tenant->default_timezone);
        $expiresLabel = $expiresAt->copy()->timezone($timezone)->format('d M Y');

        $parts = [
            "Halo *{$supplierName}*,",
            "Berikut Purchase Order resmi dari *{$sender}*:",
            '',
            "No. PO: *{$po->po_number}*",
            "Total PO: *{$totalFormatted}*",
        ];

        if ($po->expected_delivery_date) {
            $parts[] = 'Target Kirim: '.$po->expected_delivery_date->format('d M Y');
        }

        $parts[] = '';
        $parts[] = "Unduh / Lihat PDF PO Resmi (berlaku s.d. {$expiresLabel}):";
        $parts[] = $signedPdfUrl;

        if ($customMessage !== null) {
            $parts[] = '';
            $parts[] = $customMessage;
        }

        $parts[] = '';
        $parts[] = 'Mohon konfirmasi penerimaan & jadwal pengiriman. Terima kasih.';

        return implode("\n", $parts);
    }
}
