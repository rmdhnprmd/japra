<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\BankReconciliation;
use App\Models\JournalEntry;
use App\Models\SupplierBill;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Services\Finance\Pdf\ApPaymentVoucherPdfBuilder;
use App\Services\Finance\Pdf\BankReconciliationPdfBuilder;
use App\Services\Finance\Pdf\ConsolidationSummaryPdfBuilder;
use App\Services\Finance\Pdf\FinancePdfSupport;
use App\Services\Finance\Pdf\JournalVoucherPdfBuilder;
use App\Services\Finance\Pdf\TaxAmendmentDraftPdfBuilder;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Facade generating self-contained A4 PDF vouchers and compliance documents for Finance:
 * Journal Voucher, AP Payment Voucher, Bank Reconciliation, Tax Amendment SPT Draft,
 * and Inter-branch Consolidation Summary.
 */
final class FinanceDocumentPdfGenerator
{
    private readonly FinancePdfSupport $support;

    private readonly JournalVoucherPdfBuilder $journalVoucherBuilder;

    private readonly ApPaymentVoucherPdfBuilder $apPaymentVoucherBuilder;

    private readonly BankReconciliationPdfBuilder $bankReconciliationBuilder;

    private readonly TaxAmendmentDraftPdfBuilder $taxAmendmentDraftBuilder;

    private readonly ConsolidationSummaryPdfBuilder $consolidationSummaryBuilder;

    public function __construct(
        ?A4PdfHelper $pdf = null,
        ?BrandIdentityResolver $brandResolver = null,
    ) {
        $this->support = new FinancePdfSupport($pdf, $brandResolver);
        $this->journalVoucherBuilder = new JournalVoucherPdfBuilder($this->support);
        $this->apPaymentVoucherBuilder = new ApPaymentVoucherPdfBuilder($this->support);
        $this->bankReconciliationBuilder = new BankReconciliationPdfBuilder($this->support);
        $this->taxAmendmentDraftBuilder = new TaxAmendmentDraftPdfBuilder($this->support);
        $this->consolidationSummaryBuilder = new ConsolidationSummaryPdfBuilder($this->support);
    }

    public function buildFilename(string $prefix, string $identifier): string
    {
        return $this->support->buildFilename($prefix, $identifier);
    }

    /**
     * Generates raw %PDF-1.4 bytes for a Journal Entry Voucher.
     */
    public function generateJournalVoucher(Tenant $tenant, JournalEntry $entry): string
    {
        return $this->journalVoucherBuilder->generate($tenant, $entry);
    }

    /**
     * Generates raw %PDF-1.4 bytes for an AP Bill / Payment Voucher.
     */
    public function generateApPaymentVoucher(Tenant $tenant, SupplierBill $bill): string
    {
        return $this->apPaymentVoucherBuilder->generate($tenant, $bill);
    }

    /**
     * Generates raw %PDF-1.4 bytes for a Bank Reconciliation Summary & Statement Matching Report.
     */
    public function generateBankReconciliation(Tenant $tenant, BankReconciliation $rec): string
    {
        return $this->bankReconciliationBuilder->generate($tenant, $rec);
    }

    /**
     * Generates raw %PDF-1.4 bytes for a Tax Amendment (SPT Pembetulan) document.
     */
    public function generateTaxAmendmentDraft(Tenant $tenant, TaxAmendmentRecord $record): string
    {
        return $this->taxAmendmentDraftBuilder->generate($tenant, $record);
    }

    /**
     * Generates raw %PDF-1.4 bytes for an Inter-branch Consolidation Summary report.
     *
     * @param  array<string, mixed>  $report
     */
    public function generateConsolidation(Tenant $tenant, array $report): string
    {
        return $this->consolidationSummaryBuilder->generate($tenant, $report);
    }
}
