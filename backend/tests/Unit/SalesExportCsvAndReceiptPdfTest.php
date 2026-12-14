<?php

declare(strict_types=1);

use App\Models\ArAllocation;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\JournalEntry;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\CustomerReceiptPdfGenerator;
use App\Services\Sales\SalesExportCsvGenerator;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;

it('generates RFC-4180 Sales CSV exports with UTF-8 BOM and formula neutralization', function (): void {
    $formatter = new CsvExportFormatter;
    $generator = new SalesExportCsvGenerator($formatter);
    $branch = new Branch(['code' => 'JKT-01', 'name' => 'Jakarta Pusat']);

    $quotationsCsv = $generator->quotationsResponse([
        [
            'quotation_number' => 'SQ-202612-0001',
            'branch_name' => 'Jakarta Pusat',
            'customer_name' => '=HYPERLINK("http://evil")',
            'customer_code' => 'C-01',
            'status' => 'SENT',
            'valid_until' => '2026-12-31',
            'total_amount' => 1500000,
            'converted_so_number' => '',
            'created_by_name' => 'Budi Sales',
            'created_at' => '2026-12-10T10:00:00Z',
        ],
    ], $branch);

    $body = (string) $quotationsCsv->getContent();
    expect($body)->toStartWith("\xEF\xBB\xBF")
        ->and($body)->toContain('quotation_number,branch_name,customer_name')
        ->and($body)->toContain("'=HYPERLINK(")
        ->and($body)->toContain('1500000.00');
    expect($quotationsCsv->headers->get('Content-Disposition'))
        ->toContain('sales-quotations-jkt-01.csv');

    $receiptsCsv = $generator->receiptsResponse([
        [
            'receipt_number' => 'RCV-202612-0008',
            'receipt_type' => 'MULTI_INVOICE',
            'branch_name' => 'Jakarta Pusat',
            'customer_name' => 'Kopi Nusantara',
            'customer_code' => 'C-02',
            'payment_date' => '2026-12-11',
            'cash_bank_account_name' => 'BCA Operasional',
            'transfer_reference' => 'TRF-8821',
            'received_amount' => 2000000,
            'allocated_amount' => 1800000,
            'refunded_amount' => 0,
            'unallocated_amount' => 200000,
            'status' => 'POSTED',
            'verified_by_name' => 'Rina Akuntan',
        ],
    ], $branch);

    expect((string) $receiptsCsv->getContent())->toContain('RCV-202612-0008')
        ->and((string) $receiptsCsv->getContent())->toContain('200000.00');
});

it('generates valid A4 PDF bytes for multi-invoice Customer Receipt and Deposit Kwitansi', function (): void {
    $tenant = new Tenant(['legal_name' => 'PT Japra Nusantara', 'display_name' => 'Japra Nusantara']);
    $branch = new Branch(['name' => 'Cabang Jakarta', 'code' => 'JKT-01']);
    $customer = new Customer([
        'name' => 'Kafe Maju Jaya',
        'code' => 'CUST-09',
        'address' => 'Jl. Sudirman Kav 1, Jakarta',
        'phone_number' => '081200011122',
    ]);
    $account = new CashBankAccount(['name' => 'BCA Giro 881']);
    $verifier = new User(['full_name' => 'Sari Akuntan']);
    $journal = new JournalEntry(['journal_number' => 'JRN-202612-0041']);

    $invoice = new SalesInvoice([
        'invoice_number' => 'INV-202612-0010',
        'total_amount' => 1250000,
        'due_date' => Carbon::parse('2026-12-20'),
    ]);
    $alloc = new ArAllocation(['allocated_amount' => 1250000]);
    $alloc->setRelation('salesInvoice', $invoice);

    $receipt = new ArReceipt([
        'receipt_number' => 'RCV-202612-0099',
        'receipt_type' => 'MULTI_INVOICE',
        'payment_date' => Carbon::parse('2026-12-12'),
        'transfer_reference' => 'BCA-TRF-9981',
        'received_amount' => 1500000,
        'allocated_amount' => 1250000,
        'unallocated_amount' => 250000,
        'status' => 'POSTED',
        'verified_at' => Carbon::parse('2026-12-12 09:30:00'),
    ]);
    $receipt->setRelation('branch', $branch);
    $receipt->setRelation('customer', $customer);
    $receipt->setRelation('cashBankAccount', $account);
    $receipt->setRelation('verifier', $verifier);
    $receipt->setRelation('journalEntry', $journal);
    $receipt->setRelation('allocations', new Collection([$alloc]));

    $pdfBytes = (new CustomerReceiptPdfGenerator)->generate($tenant, $receipt);
    expect($pdfBytes)->toStartWith('%PDF-1.4')
        ->and($pdfBytes)->toContain('%%EOF');

    $depositReceipt = new ArReceipt([
        'receipt_number' => 'RCV-202612-0100',
        'receipt_type' => 'CUSTOMER_DEPOSIT',
        'payment_date' => Carbon::parse('2026-12-12'),
        'transfer_reference' => 'DP-771',
        'received_amount' => 500000,
        'allocated_amount' => 0,
        'unallocated_amount' => 500000,
        'status' => 'POSTED',
    ]);
    $depositReceipt->setRelation('branch', $branch);
    $depositReceipt->setRelation('customer', $customer);
    $depositReceipt->setRelation('cashBankAccount', $account);
    $depositReceipt->setRelation('verifier', $verifier);
    $depositReceipt->setRelation('allocations', new Collection);

    $depositPdfBytes = (new CustomerReceiptPdfGenerator)->generate($tenant, $depositReceipt);
    expect($depositPdfBytes)->toStartWith('%PDF-1.4')
        ->and($depositPdfBytes)->toContain('%%EOF');
});
