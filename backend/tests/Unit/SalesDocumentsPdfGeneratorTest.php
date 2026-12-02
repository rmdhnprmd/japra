<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceLine;
use App\Models\SalesQuotation;
use App\Models\SalesQuotationLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesInvoicePdfGenerator;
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
        ->and($pdf)->toContain('(Status: Overdue) Tj')
        ->and($pdf)->toContain('(OVERDUE) Tj')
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
        ->and($pdf)->toContain('(Status: Sent) Tj')
        ->and($pdf)->toContain('(Discount) Tj');
});
