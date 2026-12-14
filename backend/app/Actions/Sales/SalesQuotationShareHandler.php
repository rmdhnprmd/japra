<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Mail\SalesQuotationMail;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Sales\SalesQuotationPdfGenerator;
use App\Services\SecurityAuditLogger;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles outbound Sales Quotation sharing via PDF email attachment and signed WhatsApp links.
 */
final class SalesQuotationShareHandler
{
    public function __construct(
        private readonly SalesQuotationPdfGenerator $pdfGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation, recipient_email: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function sendEmail(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        $shareError = $this->shareabilityError($sq, $sq->status, 'emailed to customers');
        if ($shareError !== null) {
            return $shareError;
        }

        $sq->loadMissing(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']);
        $recipient = SalesQuotationSupport::resolveRecipientEmail($sq, $data);
        if ($recipient === '') {
            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'CUSTOMER_EMAIL_MISSING',
                'Customer email address is not configured. Provide a recipient email or update the customer profile.',
            );
        }

        $customMessage = SalesQuotationSupport::normalizeCustomMessage($data);
        $sentAt = now();

        $result = DB::transaction(function () use ($tenant, $actor, $sq, $recipient, $sentAt, $customMessage, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->with(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product'])
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            $lockedError = $this->shareabilityError($lockedSq, $sq->status, 'emailed to customers');
            if ($lockedError !== null) {
                return $lockedError;
            }
            /** @var SalesQuotation $lockedSq */
            $updates = [
                'last_emailed_at' => $sentAt,
                'last_emailed_to' => $recipient,
            ] + $this->buildSentTransitionUpdates($lockedSq, $actor, $sentAt);
            $lockedSq->forceFill($updates)->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_EMAILED',
                targetType: 'sales_quotation',
                targetId: $lockedSq->id,
                auditMetadata: [
                    'quotation_number' => $lockedSq->quotation_number,
                    'recipient_email' => $recipient,
                    'sent_at' => $sentAt->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );

            DB::afterCommit(function () use ($tenant, $lockedSq, $recipient, $customMessage): void {
                $pdfBytes = $this->pdfGenerator->generate($tenant, $lockedSq);
                Mail::to($recipient)->send(new SalesQuotationMail($tenant, $lockedSq, $pdfBytes, $customMessage));
            });

            return ['ok' => true, 'quotation' => $lockedSq, 'recipient_email' => $recipient];
        });

        if (! $result['ok']) {
            return $result;
        }

        return [
            'ok' => true,
            'quotation' => $result['quotation']->fresh(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']),
            'recipient_email' => $recipient,
        ];
    }

    /**
     * Generates a temporary-signed public PDF link and WhatsApp share URL (no paid WhatsApp API required).
     *
     * @param  array<string, mixed>  $data
     * @return array{
     *   ok: true,
     *   quotation: SalesQuotation,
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
        SalesQuotation $sq,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        $shareError = $this->shareabilityError($sq, $sq->status, 'shared via WhatsApp');
        if ($shareError !== null) {
            return $shareError;
        }

        $sq->loadMissing(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']);
        $phoneResult = SalesQuotationSupport::resolveWhatsappPhone($sq, $data);
        if (! $phoneResult['ok']) {
            return $phoneResult;
        }
        $normalizedPhone = $phoneResult['phone'];

        $customMessage = SalesQuotationSupport::normalizeCustomMessage($data);
        $expiresInDays = max(1, min(30, (int) ($data['expires_in_days'] ?? 7)));
        $now = now();
        $expiresAt = $now->copy()->addDays($expiresInDays);
        $signedPdfUrl = URL::temporarySignedRoute('public.sales.quotations.pdf', $expiresAt, [
            'quotationId' => $sq->id,
            'tenant' => $tenant->id,
        ]);

        $result = DB::transaction(function () use ($tenant, $actor, $sq, $normalizedPhone, $now, $expiresAt, $signedPdfUrl, $customMessage, $ipAddress): array {
            $lockedSq = SalesQuotation::query()
                ->with(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product'])
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($sq->id);

            $lockedError = $this->shareabilityError($lockedSq, $sq->status, 'shared via WhatsApp');
            if ($lockedError !== null) {
                return $lockedError;
            }
            /** @var SalesQuotation $lockedSq */
            $updates = [];
            if ($normalizedPhone !== null) {
                $updates['last_whatsapp_sent_at'] = $now;
                $updates['last_whatsapp_sent_to'] = $normalizedPhone;
            }
            $updates += $this->buildSentTransitionUpdates($lockedSq, $actor, $now);
            if ($updates !== []) {
                $lockedSq->forceFill($updates)->save();
            }

            $messageText = SalesQuotationSupport::buildWhatsappShareMessage($tenant, $lockedSq, $signedPdfUrl, $expiresAt, $customMessage);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedSq->branch_id,
                actorId: $actor->id,
                eventType: 'SALES_QUOTATION_WHATSAPP_LINK_CREATED',
                targetType: 'sales_quotation',
                targetId: $lockedSq->id,
                auditMetadata: [
                    'quotation_number' => $lockedSq->quotation_number,
                    'recipient_phone' => $normalizedPhone,
                    'expires_at' => $expiresAt->toIso8601String(),
                    'created_at' => $now->toIso8601String(),
                    'has_custom_message' => $customMessage !== null,
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'quotation' => $lockedSq, 'message_text' => $messageText];
        });

        if (! $result['ok']) {
            return $result;
        }

        /** @var SalesQuotation $updatedSq */
        $updatedSq = $result['quotation'];
        $messageText = $result['message_text'];

        return [
            'ok' => true,
            'quotation' => $updatedSq->fresh(['branch.businessUnit', 'customer', 'creator.roles', 'lines.product']),
            'signed_pdf_url' => $signedPdfUrl,
            'expires_at' => $expiresAt->toIso8601String(),
            'whatsapp_url' => $normalizedPhone !== null ? 'https://wa.me/'.$normalizedPhone.'?text='.rawurlencode($messageText) : null,
            'message_text' => $messageText,
            'recipient_phone' => $normalizedPhone,
            'filename' => A4PdfHelper::sanitizePdfFilename((string) $updatedSq->quotation_number, 'sales-quotation'),
        ];
    }

    /**
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function shareabilityError(?SalesQuotation $sq, string $fallbackStatus, string $actionPhrase): ?array
    {
        if (! $sq instanceof SalesQuotation || ! in_array($sq->status, SalesQuotationSupport::SHAREABLE_STATUSES, true)) {
            $status = $sq instanceof SalesQuotation ? $sq->status : $fallbackStatus;

            return SalesQuotationSupport::fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'QUOTATION_NOT_SHAREABLE',
                "Quotation in status {$status} cannot be {$actionPhrase}.",
            );
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function buildSentTransitionUpdates(SalesQuotation $lockedSq, User $actor, Carbon $timestamp): array
    {
        $updates = [];
        if ($lockedSq->status === 'DRAFT') {
            $updates['status'] = 'SENT';
            if ($lockedSq->sent_at === null) {
                $updates['sent_at'] = $timestamp;
            }
        }

        return $updates + DigitalSignaturePolicy::creatorSignatureStampUpdates(
            actor: $actor,
            createdBy: $lockedSq->created_by,
            existingSignature: $lockedSq->creator_signature,
            allowOverwrite: $lockedSq->status === 'DRAFT',
            signedAt: $timestamp,
        );
    }
}
