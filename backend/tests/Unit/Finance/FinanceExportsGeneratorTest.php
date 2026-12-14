<?php

declare(strict_types=1);

use App\Models\BankReconciliation;
use App\Models\BankStatementLine;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\FinanceDocumentPdfGenerator;
use App\Services\Finance\FinanceExportCsvGenerator;
use Illuminate\Support\Collection;

it('generates Finance CSV exports with UTF-8 BOM, headers, numbers, and formula sanitization', function (): void {
    $generator = new FinanceExportCsvGenerator;

    $apCsv = $generator->generateApBills([
        [
            'bill_number' => 'BILL-2026-0001',
            'branch_name' => 'Jakarta Pusat',
            'supplier_name' => '=CMD("calc") PT Supplier',
            'po_number' => 'PO-2026-0001',
            'vendor_invoice_no' => 'INV-99',
            'tax_invoice_no' => '010.000-26.000001',
            'status' => 'VERIFIED',
            'due_date' => '2026-12-31',
            'total_amount' => 1500000.0,
            'paid_amount' => 500000.0,
            'remaining_balance' => 1000000.0,
            'sod_path' => 'PATH_1_DIRECT',
            'last_payment_reference' => 'TRF-001',
            'verified_by_name' => 'Ani',
            'approved_by_name' => 'Budi',
            'paid_by_name' => 'Citra',
        ],
    ]);

    expect($apCsv)->toStartWith("\xEF\xBB\xBF")
        ->and($apCsv)->toContain('bill_number,branch_name,supplier_name,po_number')
        ->and($apCsv)->toContain('"\'=CMD(""calc"") PT Supplier"')
        ->and($apCsv)->toContain('1500000.00,500000.00,1000000.00');

    $coaCsv = $generator->generateCoaDirectory([
        [
            'code' => '1101',
            'name' => '+Kas Kecil',
            'account_type' => 'ASSET',
            'branch_id' => null,
            'is_system_account' => true,
            'is_interbranch_clearing' => false,
            'is_active' => true,
            'is_used' => true,
        ],
    ]);

    expect($coaCsv)->toStartWith("\xEF\xBB\xBF")
        ->and($coaCsv)->toContain('code,name,account_type,scope,is_system_account,is_interbranch_clearing,status,is_used')
        ->and($coaCsv)->toContain('1101,"\'+Kas Kecil",ASSET,TENANT,YES,NO,ACTIVE,YES');

    $claimsCsv = $generator->generateShortageClaims([
        [
            'id' => 'claim-1',
            'branch_name' => 'Cabang Bandung',
            'employee_name' => 'Dedi',
            'source_type' => 'CASHIER_SHIFT',
            'source_reference_id' => 'shift-1',
            'total_claim_amount' => 250000.0,
            'deducted_amount' => 100000.0,
            'remaining_balance' => 150000.0,
            'status' => 'PARTIALLY_SETTLED',
            'settlement_method' => 'PAYROLL_DEDUCTION',
            'resolved_by_name' => 'HRD',
            'resolved_at' => '2026-12-10T10:00:00Z',
            'resolution_notes' => '-Adjusted',
        ],
    ]);

    expect($claimsCsv)->toStartWith("\xEF\xBB\xBF")
        ->and($claimsCsv)->toContain('claim_id,branch_name,employee_name,source_type')
        ->and($claimsCsv)->toContain('250000.00,100000.00,150000.00')
        ->and($claimsCsv)->toContain(",'-Adjusted");

    $consCsv = $generator->generateConsolidation([
        'presentation_currency' => 'USD',
        'idr_per_presentation_unit' => 16000.0,
        'date_from' => '2026-12-01',
        'date_to' => '2026-12-14',
        'branch_count' => 2,
        'consolidated_summary' => [
            'total_revenue' => 1000.0,
            'total_cogs' => 400.0,
            'gross_profit' => 600.0,
            'total_expenses' => 200.0,
            'net_profit' => 400.0,
            'total_assets' => 5000.0,
            'total_liabilities' => 1500.0,
            'trial_balance_is_balanced' => true,
        ],
        'branches' => [
            [
                'branch_id' => 'b-1',
                'branch_name' => '@Main Branch',
                'revenue' => 1000.0,
                'cogs' => 400.0,
                'expenses' => 200.0,
                'net_profit' => 400.0,
                'total_assets' => 5000.0,
                'total_liabilities' => 1500.0,
            ],
        ],
        'eliminated_interbranch_accounts' => [
            [
                'coa_code' => '1190',
                'coa_name' => 'Interbranch Clearing',
                'debit' => 50.0,
                'credit' => 50.0,
            ],
        ],
    ]);

    expect($consCsv)->toStartWith("\xEF\xBB\xBF")
        ->and($consCsv)->toContain('META,"Presentation Currency",USD')
        ->and($consCsv)->toContain('SUMMARY,"Consolidated Totals",,1000.00,400.00,200.00,400.00,5000.00,1500.00')
        ->and($consCsv)->toContain('BRANCH,"\'@Main Branch",b-1,1000.00')
        ->and($consCsv)->toContain('ELIMINATION,"Interbranch Clearing",1190,50.00,50.00');
});

it('generates valid A4 PDF bytes for Journal Voucher, AP Voucher, Bank Reconciliation, SPT Draft, and Consolidation', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
        'default_timezone' => 'Asia/Jakarta',
    ]);
    $branch = new Branch([
        'name' => 'Cabang Jakarta Pusat',
        'code' => 'JKT-01',
        'address' => 'Jl. Sudirman No. 10, Jakarta',
        'phone_number' => '021-5550100',
        'timezone' => 'Asia/Jakarta',
    ]);
    $user = new User(['full_name' => 'Akuntan Utama']);

    $pdf = new FinanceDocumentPdfGenerator;

    // 1. Journal Voucher
    $coaCash = new ChartOfAccount(['code' => '1101', 'name' => 'Kas Operasional', 'account_type' => 'ASSET']);
    $coaRev = new ChartOfAccount(['code' => '4101', 'name' => 'Penjualan Retail', 'account_type' => 'REVENUE']);
    $jLine1 = new JournalEntryLine(['debit' => 500000, 'credit' => 0, 'memo' => 'Setoran tunai']);
    $jLine1->setRelation('account', $coaCash);
    $jLine2 = new JournalEntryLine(['debit' => 0, 'credit' => 500000, 'memo' => 'Omzet harian']);
    $jLine2->setRelation('account', $coaRev);

    $journal = new JournalEntry([
        'id' => '01950000-0000-7000-8000-000000000001',
        'journal_number' => 'JRN-2026-0001',
        'source_type' => 'MANUAL',
        'status' => 'POSTED',
        'posting_date' => '2026-12-14',
        'description' => 'Manual accrual adjustment',
        'currency_code' => 'IDR',
        'exchange_rate' => 1,
    ]);
    $journal->setRelation('branch', $branch);
    $journal->setRelation('creator', $user);
    $journal->setRelation('lines', new Collection([$jLine1, $jLine2]));

    $journalPdf = $pdf->generateJournalVoucher($tenant, $journal);
    expect($journalPdf)->toStartWith('%PDF-1.4')
        ->and($journalPdf)->toContain('%%EOF')
        ->and($journalPdf)->toContain('(JOURNAL VOUCHER) Tj')
        ->and($journalPdf)->toContain('(JRN-2026-0001) Tj')
        ->and(strlen($journalPdf))->toBeGreaterThan(1000);

    // 2. AP Payment Voucher
    $supplier = new Supplier([
        'code' => 'SUP-01',
        'name' => 'PT Sumber Pangan',
        'bank_code' => 'BCA',
        'bank_account_number' => '1234567890',
        'bank_account_holder' => 'PT Sumber Pangan',
    ]);
    $po = new PurchaseOrder(['po_number' => 'PO-2026-0088']);
    $billLine = new SupplierBillLine([
        'description' => 'Beras Premium 50kg',
        'qty' => 10,
        'unit_price' => 500000,
        'tax_rate' => 11,
        'line_total' => 5550000,
    ]);
    $bill = new SupplierBill([
        'id' => '01950000-0000-7000-8000-000000000002',
        'bill_number' => 'BILL-2026-0088',
        'vendor_invoice_no' => 'INV-SUP-88',
        'tax_invoice_no' => '010.000-26.000088',
        'status' => 'PAID',
        'total_amount' => 5550000,
        'paid_amount' => 5550000,
        'due_date' => '2026-12-20',
        'last_payment_reference' => 'BCA-TRF-9988',
        'notes' => 'Paid via BCA corporate transfer',
    ]);
    $bill->setRelation('branch', $branch);
    $bill->setRelation('supplier', $supplier);
    $bill->setRelation('purchaseOrder', $po);
    $bill->setRelation('verifier', $user);
    $bill->setRelation('approver', $user);
    $bill->setRelation('payer', $user);
    $bill->setRelation('lines', new Collection([$billLine]));

    $apPdf = $pdf->generateApPaymentVoucher($tenant, $bill);
    expect($apPdf)->toStartWith('%PDF-1.4')
        ->and($apPdf)->toContain('%%EOF')
        ->and($apPdf)->toContain('(AP VOUCHER) Tj')
        ->and($apPdf)->toContain('(BILL-2026-0088) Tj')
        ->and(strlen($apPdf))->toBeGreaterThan(1000);

    // 3. Bank Reconciliation
    $cbAcc = new CashBankAccount([
        'name' => 'BCA Giro Operasional',
        'account_type' => 'BANK',
        'bank_name' => 'BCA',
        'account_number' => '888000111',
    ]);
    $cbAcc->setRelation('account', $coaCash);
    $stmtLine = new BankStatementLine([
        'line_date' => '2026-12-12',
        'reference_no' => 'MUT-01',
        'description' => 'Transfer masuk QRIS',
        'amount' => 2500000,
        'direction' => 'CREDIT',
        'is_matched' => true,
    ]);
    $stmtLine->setRelation('matchedJournalEntry', $journal);
    $rec = new BankReconciliation([
        'id' => '01950000-0000-7000-8000-000000000003',
        'reconciliation_number' => 'REC-2026-0005',
        'statement_date' => '2026-12-14',
        'statement_ending_balance' => 12500000,
        'book_balance_snapshot' => 12500000,
        'difference_amount' => 0,
        'status' => 'RECONCILED',
        'notes' => 'Matched cleanly',
    ]);
    $rec->setRelation('branch', $branch);
    $rec->setRelation('cashBankAccount', $cbAcc);
    $rec->setRelation('reconciler', $user);
    $rec->setRelation('lines', new Collection([$stmtLine]));

    $recPdf = $pdf->generateBankReconciliation($tenant, $rec);
    expect($recPdf)->toStartWith('%PDF-1.4')
        ->and($recPdf)->toContain('%%EOF')
        ->and($recPdf)->toContain('(BANK RECONCILIATION) Tj')
        ->and($recPdf)->toContain('(REC-2026-0005) Tj')
        ->and(strlen($recPdf))->toBeGreaterThan(1000);

    // 4. Tax Amendment SPT Draft
    $tax = new TaxAmendmentRecord([
        'id' => '01950000-0000-7000-8000-000000000004',
        'original_period_ym' => '2026-10',
        'amended_period_ym' => '2026-12',
        'tax_type' => 'PPN',
        'dpp_amount' => 10000000,
        'tax_amount' => 1100000,
        'status' => 'PENDING',
        'notes' => 'Koreksi faktur pajak keluaran',
    ]);
    $tax->setRelation('branch', $branch);

    $taxPdf = $pdf->generateTaxAmendmentDraft($tenant, $tax);
    expect($taxPdf)->toStartWith('%PDF-1.4')
        ->and($taxPdf)->toContain('%%EOF')
        ->and($taxPdf)->toContain('(SPT PEMBETULAN) Tj')
        ->and(strlen($taxPdf))->toBeGreaterThan(1000);

    // 5. Inter-branch Consolidation
    $consPdf = $pdf->generateConsolidation($tenant, [
        'presentation_currency' => 'IDR',
        'idr_per_presentation_unit' => 1.0,
        'date_from' => '2026-12-01',
        'date_to' => '2026-12-14',
        'branch_count' => 1,
        'consolidated_summary' => [
            'total_revenue' => 25000000,
            'total_cogs' => 12000000,
            'gross_profit' => 13000000,
            'total_expenses' => 5000000,
            'net_profit' => 8000000,
            'total_assets' => 80000000,
            'total_liabilities' => 20000000,
            'trial_balance_is_balanced' => true,
        ],
        'branches' => [
            [
                'branch_id' => 'b-1',
                'branch_name' => 'Cabang Jakarta Pusat',
                'revenue' => 25000000,
                'cogs' => 12000000,
                'expenses' => 5000000,
                'net_profit' => 8000000,
                'total_assets' => 80000000,
                'total_liabilities' => 20000000,
            ],
        ],
        'eliminated_interbranch_accounts' => [
            [
                'coa_code' => '1190',
                'coa_name' => 'Interbranch Clearing Asset',
                'debit' => 1000000,
                'credit' => 1000000,
            ],
        ],
    ]);

    expect($consPdf)->toStartWith('%PDF-1.4')
        ->and($consPdf)->toContain('%%EOF')
        ->and($consPdf)->toContain('(INTER-BRANCH CONSOLIDATION) Tj')
        ->and(strlen($consPdf))->toBeGreaterThan(1000);
});
