<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Purchasing\PurchaseOrderPdfGenerator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;

it('generates valid A4 PDF with accurate right alignment and centered watermark for draft POs', function (): void {
    $tenant = new Tenant([
        'legal_name' => 'PT Japra Nusantara Retail',
        'display_name' => 'PT Japra Nusantara Retail',
    ]);
    $branch = new Branch([
        'name' => 'Cabang Jakarta Pusat',
        'code' => 'JKT-01',
        'address' => 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Pusat',
        'phone_number' => '021-5551234',
    ]);
    $supplier = new Supplier([
        'name' => 'PT Sumber Kopi QA',
        'code' => 'SUP-QA-02',
        'contact_email' => 'qa.supplier@kopi.test',
        'phone_number' => '085714768038',
        'tax_id_npwp' => '01.234.567.8-901.000',
        'payment_terms_days' => 21,
    ]);
    $creator = new User(['full_name' => 'BM Jakarta Pusat']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'BRANCH_MANAGER', 'name' => 'Branch Manager'])]));
    $approver = new User(['full_name' => 'Owner QA Japra']);
    $approver->setRelation('roles', new Collection([new Role(['code' => 'TENANT_ADMIN', 'name' => 'Tenant Admin'])]));

    $product1 = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line1 = new PurchaseOrderLine([
        'ordered_qty' => 1,
        'uom_name' => 'BOX',
        'unit_price' => 45000,
        'tax_rate' => 0.11,
        'line_total' => 49950,
    ]);
    $line1->setRelation('product', $product1);

    $product2 = new Product([
        'sku' => 'ESP-BLND-1KG',
        'name' => 'Espresso House Blend Single Origin Specialty Roast 1kg Pack',
    ]);
    $line2 = new PurchaseOrderLine([
        'ordered_qty' => 2,
        'uom_name' => 'PACK',
        'unit_price' => 399600,
        'tax_rate' => 0.11,
        'line_total' => 887112,
    ]);
    $line2->setRelation('product', $product2);

    $po = new PurchaseOrder([
        'po_number' => 'PO-202611-0004',
        'status' => 'DRAFT',
        'expected_delivery_date' => '2026-11-27',
        'notes' => "Jangan lupa bawa faktur nya yah\nKirim ke gudang belakang.",
        'total_amount' => 937062,
    ]);
    $po->created_at = Carbon::parse('2026-11-26 20:40:00', 'Asia/Jakarta')->utc();
    $po->setRelation('branch', $branch);
    $po->setRelation('supplier', $supplier);
    $po->setRelation('creator', $creator);
    $po->setRelation('approver', $approver);
    $po->setRelation('lines', new Collection([$line1, $line2]));

    $generator = new PurchaseOrderPdfGenerator;
    $pdf = $generator->generate($tenant, $po);

    expect($pdf)->toStartWith('%PDF-1.4');
    expect($pdf)->toContain('%%EOF');
    expect($pdf)->toContain('(PURCHASE ORDER) Tj');
    expect($pdf)->toContain('(DRAFT) Tj');
    expect($pdf)->toContain('(PO-202611-0004) Tj');
    expect($pdf)->toContain('(Prepared By: BM - Jakarta Pusat) Tj');
    expect($pdf)->toContain('(Approved By: Owner - QA Japra) Tj');
    expect($pdf)->toContain('(BM - Jakarta Pusat) Tj');
    expect($pdf)->toContain('(Owner - QA Japra) Tj');
    expect($pdf)->not->toContain('BM - BM');
    expect($pdf)->not->toContain('Owner - Owner');

    // Verify embedded Urbanist & JetBrains Mono TrueType fonts
    expect($pdf)->toContain('/Subtype /TrueType');
    expect($pdf)->toContain('/BaseFont /Urbanist-Regular');
    expect($pdf)->toContain('/BaseFont /Urbanist-Bold');
    expect($pdf)->toContain('/BaseFont /JetBrainsMono-Regular');
    expect($pdf)->toContain('/BaseFont /JetBrainsMono-Bold');
    expect($pdf)->toContain('/FontFile2 ');

    // Verify PURCHASE ORDER (16.5pt Urbanist-Bold) right-aligns cleanly to RIGHT_X (553.28)
    preg_match('/1 0 0 1 ([0-9.]+) [0-9.]+ Tm\n\(PURCHASE ORDER\) Tj/', $pdf, $matches);
    expect($matches)->toHaveCount(2);
    $xOrigin = (float) $matches[1];
    expect($xOrigin)->toBeGreaterThan(400.0)->toBeLessThan(425.0);
});

it('generates clean approved PDF without watermark and embeds valid signatures', function (): void {
    $tenant = new Tenant(['legal_name' => 'PT Japra Nusantara Retail']);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $supplier = new Supplier(['name' => 'PT Sumber Kopi QA', 'payment_terms_days' => 21]);
    $creator = new User(['full_name' => 'Budi Santoso']);
    $creator->setRelation('roles', new Collection([new Role(['code' => 'PURCHASING', 'name' => 'Purchasing Staff'])]));
    $approver = new User(['full_name' => 'Siti Aminah']);
    $approver->setRelation('roles', new Collection([new Role(['code' => 'TENANT_ADMIN', 'name' => 'Tenant Admin'])]));

    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new PurchaseOrderLine([
        'ordered_qty' => 1,
        'uom_name' => 'BOX',
        'unit_price' => 45000,
        'tax_rate' => 0.11,
        'line_total' => 49950,
    ]);
    $line->setRelation('product', $product);

    $img = imagecreatetruecolor(80, 24);
    ob_start();
    imagepng($img);
    $pngBytes = (string) ob_get_clean();
    unset($img);
    $sigDataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

    $po = new PurchaseOrder([
        'po_number' => 'PO-202611-0005',
        'status' => 'APPROVED',
        'total_amount' => 49950,
        'creator_signature' => $sigDataUrl,
        'approver_signature' => $sigDataUrl,
    ]);
    $po->created_at = Carbon::parse('2026-11-26 20:40:00', 'Asia/Jakarta')->utc();
    $po->creator_signed_at = Carbon::parse('2026-11-26 20:40:00', 'Asia/Jakarta')->utc();
    $po->approved_at = Carbon::parse('2026-11-26 20:45:00', 'Asia/Jakarta')->utc();
    $po->setRelation('branch', $branch);
    $po->setRelation('supplier', $supplier);
    $po->setRelation('creator', $creator);
    $po->setRelation('approver', $approver);
    $po->setRelation('lines', new Collection([$line]));

    $pdf = (new PurchaseOrderPdfGenerator)->generate($tenant, $po);

    expect($pdf)->toStartWith('%PDF-1.4');
    expect($pdf)->not->toContain('(DRAFT) Tj');
    expect($pdf)->toContain('/ImCreator');
    expect($pdf)->toContain('/ImApprover');
    expect($pdf)->toContain('(Prepared By: Purchasing - Budi Santoso) Tj');
    expect($pdf)->toContain('(Approved By: Owner - Siti Aminah) Tj');
});
