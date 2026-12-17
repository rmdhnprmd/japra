<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;

/**
 * Issues B2B Commercial Sales Invoices (from confirmed/delivered Sales Order or manual Accountant draft)
 * and posts balanced AR + Revenue + PPN Output GL entries (PRD 03 §6.4.1 & PRD 18 §5.1).
 */
final class CreateSalesInvoiceAction
{
    /**
     * Bounded relations shared with SalesInvoiceController so post-action payloads need no controller reload.
     *
     * @var list<string>
     */
    public const API_RELATIONS = [
        'branch:id,business_unit_id,code,name,address,phone_number',
        'branch.businessUnit:id,name,brand_name,logo_data_url',
        'customer:id,code,name,pic_name,location_name,avatar_data_url,address,phone_number,contact_email,tax_id_npwp',
        'salesOrder:id,tenant_id,branch_id,sales_quotation_id,so_number,status,total_amount,created_by,approved_by,submitted_at,confirmed_at,created_at',
        'creator:id,full_name,avatar_data_url',
        'verifier:id,full_name',
        'lines.product:id,sku,name,base_uom',
        'lines.salesOrderLine:id,uom_name',
        'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,ar_credited_amount,credit_liability_amount,created_at',
    ];

    private readonly SalesInvoiceLineCalculator $lineCalculator;

    private readonly SalesInvoiceSupport $invoiceSupport;

    private readonly SalesInvoiceCreationHandler $creationHandler;

    private readonly SalesInvoiceIssuanceHandler $issuanceHandler;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        ?SalesInvoiceLineCalculator $lineCalculator = null,
        ?SalesInvoiceSupport $invoiceSupport = null,
        ?SalesInvoiceCreationHandler $creationHandler = null,
        ?SalesInvoiceIssuanceHandler $issuanceHandler = null,
        ?TransactionCurrencyResolver $currencyResolver = null,
    ) {
        $this->lineCalculator = $lineCalculator ?? new SalesInvoiceLineCalculator($this->support);
        $this->invoiceSupport = $invoiceSupport ?? new SalesInvoiceSupport(
            $this->ledger,
            $this->sodEngine,
            $this->auditLogger,
        );
        $this->creationHandler = $creationHandler ?? new SalesInvoiceCreationHandler(
            $this->numberGenerator,
            $this->auditLogger,
            $this->invoiceSupport,
            $this->lineCalculator,
            $currencyResolver ?? app(TransactionCurrencyResolver::class),
        );
        $this->issuanceHandler = $issuanceHandler ?? new SalesInvoiceIssuanceHandler(
            $this->invoiceSupport,
            $this->lineCalculator,
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        $validIdempotencyKey = $this->invoiceSupport->validIdempotencyKey($idempotencyKey);
        if ($validIdempotencyKey !== null) {
            $existing = $this->invoiceSupport->findByIdempotencyKey($tenant->id, $validIdempotencyKey);
            if ($existing instanceof SalesInvoice) {
                return ['ok' => true, 'invoice' => $existing->load(self::API_RELATIONS)];
            }
        }

        $context = $this->invoiceSupport->resolveCreationContext($tenant, $branch, $data);
        if (! $context['ok']) {
            return $context;
        }

        return $this->creationHandler->create(
            tenant: $tenant,
            branch: $branch,
            actor: $actor,
            data: $data,
            salesOrder: $context['salesOrder'],
            customer: $context['customer'],
            manualLines: $context['manualLines'],
            validIdempotencyKey: $validIdempotencyKey,
            ipAddress: $ipAddress,
        );
    }

    /**
     * Issues an existing DRAFT Sales Invoice, transitioning any linked SO to INVOICED and posting AR + Revenue + VAT GL.
     *
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function issue(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        ?string $ipAddress = null,
    ): array {
        return $this->issuanceHandler->issue($tenant, $branch, $actor, $invoice, $ipAddress);
    }

    /**
     * Cancels (voids) a DRAFT Sales Invoice while preserving its sequential number and audit trail.
     *
     * @return array{ok: true, invoice: SalesInvoice}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        ?string $ipAddress = null,
    ): array {
        return $this->creationHandler->cancel($tenant, $branch, $actor, $invoice, $ipAddress);
    }
}
