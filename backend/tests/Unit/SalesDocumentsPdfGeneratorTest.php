<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Models\SalesQuotation;
use App\Models\SalesQuotationLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesInvoicePdfGenerator;
use App\Services\Sales\SalesOrderPdfGenerator;
use App\Services\Sales\SalesQuotationPdfGenerator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;

it('generates Sales Invoice PDF with embedded Urbanist and JetBrains Mono fonts and overdue watermark', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
    ]);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $customer = new Customer([
        'name' => 'Kafe Nusantara Jaya',
        'code' => 'CUST-01',
        'pic_name' => 'Rina Kartika',
        'address' => 'Jl. Kemang Raya No. 12, Jakarta',
        'phone_number' => '081299988877',
        'contact_email' => 'billing@kafenusantara.test',
        'tax_id_npwp' => '02.345.678.9-012.000',
    ]);
    $creator = new User(['full_name' => 'Accountant JKT']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'ACCOUNTANT', 'name' => 'Accountant'])]));
    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new SalesInvoiceLine([
        'description' => 'Kopi Arabika Gayo 250g',
        'qty' => 4,
        'unit_price' => 120000,
        'tax_rate' => 0.11,
        'line_total' => 532800,
    ]);
    $line->setRelation('product', $product);

    $invoice = new SalesInvoice([
        'invoice_number' => 'INV-202611-0012',
        'status' => 'OVERDUE',
        'due_date' => '2026-11-20',
        'tax_invoice_no' => '010.000-26.00009999',
        'total_amount' => 532800,
        'paid_amount' => 200000,
        'credited_amount' => 0,
    ]);
    $invoice->created_at = Carbon::parse('2026-11-10 10:30:00', 'Asia/Jakarta')->utc();
    $invoice->setRelation('branch', $branch);
    $invoice->setRelation('customer', $customer);
    $invoice->setRelation('creator', $creator);
    $invoice->setRelation('lines', new Collection([$line]));

    $pdf = (new SalesInvoicePdfGenerator)->generate($tenant, $invoice);

    expect($pdf)->toStartWith('%PDF-1.4')
        ->and($pdf)->toContain('%%EOF')
        ->and($pdf)->toContain('/BaseFont /Urbanist-Regular')
        ->and($pdf)->toContain('/BaseFont /Urbanist-Bold')
        ->and($pdf)->toContain('/BaseFont /JetBrainsMono-Regular')
        ->and($pdf)->toContain('/BaseFont /JetBrainsMono-Bold')
        ->and($pdf)->toContain('(SALES INVOICE) Tj')
        ->and($pdf)->toContain('(INV-202611-0012) Tj')
        ->and($pdf)->not->toContain('(Status:')
        ->and($pdf)->toContain('(OVERDUE) Tj')
        ->and($pdf)->toContain('(Kafe Nusantara Jaya) Tj')
        ->and($pdf)->toContain('(PIC / Attn: Rina Kartika) Tj')
        ->and($pdf)->not->toContain('[CUST-01]')
        ->and($pdf)->toContain('(SKU: [KPI-GAYO-250]) Tj');
});

it('generates Sales Quotation PDF with embedded Urbanist and JetBrains Mono fonts and discount summary', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
    ]);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $customer = new Customer([
        'name' => 'Kafe Nusantara Jaya',
        'code' => 'CUST-01',
        'pic_name' => 'Rina Kartika',
        'payment_terms_days' => 30,
    ]);
    $creator = new User(['full_name' => 'Sales JKT']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'SALES_STAFF', 'name' => 'Sales Staff'])]));
    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new SalesQuotationLine([
        'qty' => 10,
        'uom_name' => 'PACK',
        'unit_price' => 100000,
        'discount_amount' => 50000,
        'tax_rate' => 0.11,
        'line_total' => 1054500,
    ]);
    $line->setRelation('product', $product);

    $quotation = new SalesQuotation([
        'quotation_number' => 'SQ-202611-0005',
        'status' => 'SENT',
        'valid_until' => '2026-12-15',
        'total_amount' => 1054500,
    ]);
    $quotation->created_at = Carbon::parse('2026-11-27 15:39:15', 'Asia/Jakarta')->utc();
    $quotation->sent_at = Carbon::parse('2026-11-27 16:00:00', 'Asia/Jakarta')->utc();
    $quotation->setRelation('branch', $branch);
    $quotation->setRelation('customer', $customer);
    $quotation->setRelation('creator', $creator);
    $quotation->setRelation('lines', new Collection([$line]));

    $pdf = (new SalesQuotationPdfGenerator)->generate($tenant, $quotation);

    expect($pdf)->toStartWith('%PDF-1.4')
        ->and($pdf)->toContain('%%EOF')
        ->and($pdf)->toContain('/BaseFont /Urbanist-Regular')
        ->and($pdf)->toContain('/BaseFont /JetBrainsMono-Bold')
        ->and($pdf)->toContain('(SALES QUOTATION) Tj')
        ->and($pdf)->toContain('(SQ-202611-0005) Tj')
        ->and($pdf)->not->toContain('(Status:')
        ->and($pdf)->toContain('(PIC / Attn: Rina Kartika) Tj')
        ->and($pdf)->toContain('(Rina Kartika) Tj')
        ->and($pdf)->toContain('(Kafe Nusantara Jaya) Tj')
        ->and($pdf)->not->toContain('Authorized Signature')
        ->and($pdf)->not->toContain('[CUST-01]')
        ->and($pdf)->toContain('(Discount) Tj');
});

it('embeds snapshotted creator signature in Sales Quotation PDF', function (): void {
    $tenant = new Tenant(['legal_name' => 'PT Japra Nusantara Retail']);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $customer = new Customer(['name' => 'Kafe Nusantara Jaya', 'payment_terms_days' => 30]);
    $creator = new User(['full_name' => 'Sales JKT']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'SALES_STAFF', 'name' => 'Sales Staff'])]));
    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new SalesQuotationLine([
        'qty' => 2,
        'uom_name' => 'PACK',
        'unit_price' => 100000,
        'discount_amount' => 0,
        'tax_rate' => 0.11,
        'line_total' => 222000,
    ]);
    $line->setRelation('product', $product);

    $img = imagecreatetruecolor(80, 24);
    ob_start();
    imagepng($img);
    $pngBytes = (string) ob_get_clean();
    unset($img);
    $sigDataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

    $quotation = new SalesQuotation([
        'quotation_number' => 'SQ-202612-0009',
        'status' => 'SENT',
        'valid_until' => '2026-12-30',
        'total_amount' => 222000,
        'creator_signature' => $sigDataUrl,
    ]);
    $quotation->created_at = Carbon::parse('2026-12-05 10:00:00', 'Asia/Jakarta')->utc();
    $quotation->creator_signed_at = Carbon::parse('2026-12-05 10:05:00', 'Asia/Jakarta')->utc();
    $quotation->setRelation('branch', $branch);
    $quotation->setRelation('customer', $customer);
    $quotation->setRelation('creator', $creator);
    $quotation->setRelation('lines', new Collection([$line]));

    $pdf = (new SalesQuotationPdfGenerator)->generate($tenant, $quotation);

    expect($pdf)->toStartWith('%PDF-1.4')
        ->and($pdf)->toContain('/ImCreator')
        ->and($pdf)->toContain('(Digitally Signed | 05 Dec 2026, 10:05 WIB) Tj')
        ->and($pdf)->not->toContain('(DRAFT) Tj');
});

it('generates Sales Order PDF with watermark for pending orders and 3 signature blocks when confirmed', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'Japra Nusantara',
    ]);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $customer = new Customer([
        'name' => 'Kafe Nusantara Jaya',
        'code' => 'CUST-01',
        'pic_name' => 'Rina Kartika',
        'payment_terms_days' => 30,
    ]);
    $creator = new User(['full_name' => 'Siti Sales']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'SALES_STAFF', 'name' => 'Sales Staff'])]));
    $approver = new User(['full_name' => 'Budi Manager']);
    $approver->setRelation('roles', new Collection([new Role(['code' => 'BRANCH_MANAGER', 'name' => 'Branch Manager'])]));
    $sourceQuote = new SalesQuotation(['quotation_number' => 'QUO-202612-0001']);
    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new SalesOrderLine([
        'ordered_qty' => 5,
        'uom_name' => 'PACK',
        'unit_price' => 100000,
        'discount_amount' => 25000,
        'tax_rate' => 0.11,
        'line_total' => 527250,
    ]);
    $line->setRelation('product', $product);

    $img = imagecreatetruecolor(80, 24);
    ob_start();
    imagepng($img);
    $pngBytes = (string) ob_get_clean();
    unset($img);
    $sigDataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

    $pendingOrder = new SalesOrder([
        'so_number' => 'SO-202612-0001',
        'status' => 'PENDING_APPROVAL',
        'payment_terms_type' => 'CREDIT',
        'discount_amount' => 25000,
        'has_special_discount' => true,
        'total_amount' => 527250,
        'creator_signature' => $sigDataUrl,
    ]);
    $pendingOrder->created_at = Carbon::parse('2026-12-05 11:00:00', 'Asia/Jakarta')->utc();
    $pendingOrder->creator_signed_at = Carbon::parse('2026-12-05 11:02:00', 'Asia/Jakarta')->utc();
    $pendingOrder->setRelation('branch', $branch);
    $pendingOrder->setRelation('customer', $customer);
    $pendingOrder->setRelation('creator', $creator);
    $pendingOrder->setRelation('salesQuotation', $sourceQuote);
    $pendingOrder->setRelation('lines', new Collection([$line]));

    $pendingPdf = (new SalesOrderPdfGenerator)->generate($tenant, $pendingOrder);

    expect($pendingPdf)->toStartWith('%PDF-1.4')
        ->and($pendingPdf)->toContain('(SALES ORDER) Tj')
        ->and($pendingPdf)->toContain('(SO-202612-0001) Tj')
        ->and($pendingPdf)->not->toContain('(Status:')
        ->and($pendingPdf)->toContain('(PENDING APPROVAL) Tj')
        ->and($pendingPdf)->toContain('(PREPARED BY) Tj')
        ->and($pendingPdf)->toContain('(APPROVED BY) Tj')
        ->and($pendingPdf)->toContain('(CUSTOMER ACCEPTANCE) Tj')
        ->and($pendingPdf)->toContain('(PIC / Attn: Rina Kartika) Tj')
        ->and($pendingPdf)->toContain('(Rina Kartika) Tj')
        ->and($pendingPdf)->toContain('(Kafe Nusantara Jaya) Tj')
        ->and($pendingPdf)->not->toContain('Authorized Signature')
        ->and($pendingPdf)->not->toContain('[CUST-01]')
        ->and($pendingPdf)->toContain('/ImCreator')
        ->and($pendingPdf)->not->toContain('/ImApprover');

    $confirmedOrder = new SalesOrder([
        'so_number' => 'SO-202612-0002',
        'status' => 'CONFIRMED',
        'payment_terms_type' => 'CREDIT',
        'discount_amount' => 25000,
        'has_special_discount' => true,
        'total_amount' => 527250,
        'creator_signature' => $sigDataUrl,
        'approver_signature' => $sigDataUrl,
    ]);
    $confirmedOrder->created_at = Carbon::parse('2026-12-05 11:00:00', 'Asia/Jakarta')->utc();
    $confirmedOrder->creator_signed_at = Carbon::parse('2026-12-05 11:02:00', 'Asia/Jakarta')->utc();
    $confirmedOrder->approved_at = Carbon::parse('2026-12-05 11:10:00', 'Asia/Jakarta')->utc();
    $confirmedOrder->confirmed_at = Carbon::parse('2026-12-05 11:10:00', 'Asia/Jakarta')->utc();
    $confirmedOrder->setRelation('branch', $branch);
    $confirmedOrder->setRelation('customer', $customer);
    $confirmedOrder->setRelation('creator', $creator);
    $confirmedOrder->setRelation('approver', $approver);
    $confirmedOrder->setRelation('salesQuotation', $sourceQuote);
    $confirmedOrder->setRelation('lines', new Collection([$line]));

    $confirmedPdf = (new SalesOrderPdfGenerator)->generate($tenant, $confirmedOrder);

    expect($confirmedPdf)->toStartWith('%PDF-1.4')
        ->and($confirmedPdf)->not->toContain('(PENDING APPROVAL) Tj')
        ->and($confirmedPdf)->not->toContain('(DRAFT) Tj')
        ->and($confirmedPdf)->toContain('/ImCreator')
        ->and($confirmedPdf)->toContain('/ImApprover')
        ->and($confirmedPdf)->toContain('(Prepared By: Sales - Siti Sales) Tj')
        ->and($confirmedPdf)->toContain('(Approved By: BM - Budi Manager) Tj')
        ->and($confirmedPdf)->not->toContain('(SYSTEM VERIFIED) Tj');

    $autoConfirmedCashOrder = new SalesOrder([
        'so_number' => 'SO-202612-0003',
        'status' => 'CONFIRMED',
        'payment_terms_type' => 'CASH',
        'discount_amount' => 0,
        'has_special_discount' => false,
        'total_amount' => 555000,
        'creator_signature' => $sigDataUrl,
    ]);
    $autoConfirmedCashOrder->created_at = Carbon::parse('2026-12-05 11:00:00', 'Asia/Jakarta')->utc();
    $autoConfirmedCashOrder->creator_signed_at = Carbon::parse('2026-12-05 11:02:00', 'Asia/Jakarta')->utc();
    $autoConfirmedCashOrder->confirmed_at = Carbon::parse('2026-12-05 11:02:00', 'Asia/Jakarta')->utc();
    $autoConfirmedCashOrder->setRelation('branch', $branch);
    $autoConfirmedCashOrder->setRelation('customer', $customer);
    $autoConfirmedCashOrder->setRelation('creator', $creator);
    $autoConfirmedCashOrder->setRelation('approver', null);
    $autoConfirmedCashOrder->setRelation('salesQuotation', null);
    $autoConfirmedCashOrder->setRelation('lines', new Collection([$line]));

    $autoConfirmedPdf = (new SalesOrderPdfGenerator)->generate($tenant, $autoConfirmedCashOrder);

    expect($autoConfirmedPdf)->toStartWith('%PDF-1.4')
        ->and($autoConfirmedPdf)->toContain('(Prepared By: Sales - Siti Sales) Tj')
        ->and($autoConfirmedPdf)->toContain('(Authorization: Auto-Confirmed \\(Cash Policy\\)) Tj')
        ->and($autoConfirmedPdf)->toContain('(CONFIRMATION) Tj')
        ->and($autoConfirmedPdf)->toContain('(AUTO-CONFIRMED) Tj')
        ->and($autoConfirmedPdf)->toContain('(SYSTEM VERIFIED) Tj')
        ->and($autoConfirmedPdf)->toContain('(Auto-Confirmed) Tj')
        ->and($autoConfirmedPdf)->toContain('/ImCreator')
        ->and($autoConfirmedPdf)->not->toContain('/ImApprover')
        ->and($autoConfirmedPdf)->not->toContain('(Approved By:');
});
