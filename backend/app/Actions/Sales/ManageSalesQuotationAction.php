<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sales\SalesQuotationPdfGenerator;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;

/**
 * Coordinates B2B Sales Quotations, sharing, PDF rendering, and one-click conversion into Sales Orders (PRD 03 §6.4.1 & PRD 22 §3.2).
 */
final class ManageSalesQuotationAction
{
    /** @var list<string> */
    public const array SHAREABLE_STATUSES = SalesQuotationSupport::SHAREABLE_STATUSES;

    /** @var list<string> */
    public const array PUBLIC_PDF_STATUSES = SalesQuotationSupport::PUBLIC_PDF_STATUSES;

    private readonly SalesQuotationDraftHandler $draftHandler;

    private readonly SalesQuotationConversionHandler $conversionHandler;

    private readonly SalesQuotationShareHandler $shareHandler;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly SalesQuotationPdfGenerator $pdfGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        ?SalesQuotationDraftHandler $draftHandler = null,
        ?SalesQuotationConversionHandler $conversionHandler = null,
        ?SalesQuotationShareHandler $shareHandler = null,
        ?TransactionCurrencyResolver $currencyResolver = null,
    ) {
        $this->draftHandler = $draftHandler ?? new SalesQuotationDraftHandler(
            $this->numberGenerator,
            $this->support,
            $this->auditLogger,
            $currencyResolver ?? app(TransactionCurrencyResolver::class),
        );
        $this->conversionHandler = $conversionHandler ?? new SalesQuotationConversionHandler(
            $this->numberGenerator,
            $this->auditLogger,
        );
        $this->shareHandler = $shareHandler ?? new SalesQuotationShareHandler(
            $this->pdfGenerator,
            $this->auditLogger,
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function update(Tenant $tenant, User $actor, SalesQuotation $sq, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->update($tenant, $actor, $sq, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, quotation: SalesQuotation}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesQuotation $sq, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $sq, $ipAddress);
    }

    /**
     * @return array{ok: true, quotation: SalesQuotation, sales_order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function convertToSalesOrder(
        Tenant $tenant,
        User $actor,
        SalesQuotation $sq,
        string $paymentTermsType = 'CASH',
        ?string $ipAddress = null,
    ): array {
        return $this->conversionHandler->convertToSalesOrder($tenant, $actor, $sq, $paymentTermsType, $ipAddress);
    }

    /**
     * @return array{ok: true, bytes: string, filename: string}
     */
    public function generatePdf(Tenant $tenant, SalesQuotation $sq): array
    {
        return [
            'ok' => true,
            'bytes' => $this->pdfGenerator->generate($tenant, $sq),
            'filename' => A4PdfHelper::sanitizePdfFilename($sq->quotation_number, 'sales-quotation'),
        ];
    }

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
        return $this->shareHandler->sendEmail($tenant, $actor, $sq, $data, $ipAddress);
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
        return $this->shareHandler->createWhatsappLink($tenant, $actor, $sq, $data, $ipAddress);
    }
}
