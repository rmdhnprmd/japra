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
use App\Services\Rbac\DigitalSignaturePolicy;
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
        'pic_name' => 'Hendra Wijaya',
        'contact_email' => 'qa.supplier@kopi.test',
        'phone_number' => '085714768038',
        'tax_id_npwp' => '01.234.567.8-901.000',
        'payment_terms_days' => 21,
    ]);
    $creator = new User(['full_name' => 'BM Jakarta Pusat', 'phone_number' => '081298765432']);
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
    expect($pdf)->not->toContain('(Status:');
    expect($pdf)->not->toContain('[SUP-QA-02]');
    expect($pdf)->toContain('(PIC / Attn: Hendra Wijaya) Tj');
    expect($pdf)->not->toContain('(Prepared By:');
    expect($pdf)->not->toContain('(Approved By:');
    expect($pdf)->toContain('(Ship To: Cabang Jakarta Pusat \\(JKT-01\\)) Tj');
    expect($pdf)->toContain('(PIC: BM Jakarta Pusat) Tj');
    expect($pdf)->toContain('(Phone / WA: 081298765432) Tj');
    expect(substr_count($pdf, 'Jl. Jend. Sudirman'))->toBeGreaterThanOrEqual(2);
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
    expect($pdf)->not->toContain('(Status:');
    expect($pdf)->not->toContain('(PIC / Attn:');
    expect($pdf)->not->toContain('(Prepared By:');
    expect($pdf)->not->toContain('(Approved By:');
    expect($pdf)->toContain('(PIC: Budi Santoso) Tj');
    expect(substr_count($pdf, 'Phone / WA:'))->toBe(1);
    expect($pdf)->toContain('(Purchasing - Budi Santoso) Tj');
    expect($pdf)->toContain('(Owner - Siti Aminah) Tj');
});

it('auto-trims transparent padding around signature ink and renders it prominently in PO PDFs', function (): void {
    $canvas = imagecreatetruecolor(440, 160);
    imagealphablending($canvas, false);
    imagesavealpha($canvas, true);
    $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
    imagefilledrectangle($canvas, 0, 0, 439, 159, $transparent);
    $ink = imagecolorallocatealpha($canvas, 15, 23, 42, 0);
    imagefilledrectangle($canvas, 180, 50, 259, 109, $ink);

    ob_start();
    imagepng($canvas);
    $rawPng = (string) ob_get_clean();
    unset($canvas);
    $paddedSigDataUrl = 'data:image/png;base64,'.base64_encode($rawPng);

    $normalized = (new DigitalSignaturePolicy)->normalizeSignatureDataUrl($paddedSigDataUrl);
    expect($normalized)->not->toBeNull();
    $decodedPng = base64_decode(substr((string) $normalized, strlen('data:image/png;base64,')), true);
    $normImg = imagecreatefromstring((string) $decodedPng);
    expect($normImg)->not->toBeFalse();
    expect(imagesx($normImg))->toBeLessThan(120)
        ->and(imagesy($normImg))->toBeLessThan(100);
    unset($normImg);

    $tenant = new Tenant(['legal_name' => 'PT Japra Nusantara Retail']);
    $branch = new Branch(['name' => 'Cabang Jakarta Pusat', 'code' => 'JKT-01']);
    $supplier = new Supplier(['name' => 'PT Sumber Kopi QA', 'payment_terms_days' => 21]);
    $creator = new User(['full_name' => 'Budi Santoso']);
    $approver = new User(['full_name' => 'Siti Aminah']);
    $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
    $line = new PurchaseOrderLine([
        'ordered_qty' => 1,
        'uom_name' => 'BOX',
        'unit_price' => 45000,
        'tax_rate' => 0.11,
        'line_total' => 49950,
    ]);
    $line->setRelation('product', $product);

    $po = new PurchaseOrder([
        'po_number' => 'PO-202611-0006',
        'status' => 'APPROVED',
        'total_amount' => 49950,
        'creator_signature' => $paddedSigDataUrl,
    ]);
    $po->created_at = Carbon::parse('2026-11-26 20:40:00', 'Asia/Jakarta')->utc();
    $po->setRelation('branch', $branch);
    $po->setRelation('supplier', $supplier);
    $po->setRelation('creator', $creator);
    $po->setRelation('approver', $approver);
    $po->setRelation('lines', new Collection([$line]));

    $pdf = (new PurchaseOrderPdfGenerator)->generate($tenant, $po);

    expect(preg_match('/\/ImCreator (\d+) 0 R/', $pdf, $objMatch))->toBe(1);
    $imgObjId = $objMatch[1];
    expect(preg_match('/\b'.$imgObjId.' 0 obj\n<< \/Type \/XObject \/Subtype \/Image \/Width (\d+) \/Height (\d+)/', $pdf, $dimMatch))->toBe(1);
    expect((int) $dimMatch[1])->toBeLessThan(120)
        ->and((int) $dimMatch[2])->toBeLessThan(100);

    expect(preg_match('/([0-9.]+) 0 0 ([0-9.]+) [0-9.]+ [0-9.]+ cm\n\/ImCreator Do/', $pdf, $drawMatch))->toBe(1);
    expect((float) $drawMatch[2])->toBeGreaterThanOrEqual(55.0);
});

it('formats PO PDF timestamps in branch or tenant workspace timezone without mutating Carbon instances (B-15)', function (): void {
    $makePoWithTimestamps = function (?string $branchTimezone, ?string $tenantTimezone): array {
        $tenant = new Tenant([
            'legal_name' => 'PT Japra Nusantara Retail',
            'default_timezone' => $tenantTimezone,
        ]);
        $branch = new Branch([
            'name' => 'Cabang Regional',
            'code' => 'REG-01',
            'timezone' => $branchTimezone,
        ]);
        $supplier = new Supplier(['name' => 'PT Sumber Kopi QA', 'payment_terms_days' => 14]);
        $creator = new User(['full_name' => 'Budi Santoso']);
        $approver = new User(['full_name' => 'Siti Aminah']);
        $product = new Product(['sku' => 'KPI-GAYO-250', 'name' => 'Kopi Arabika Gayo 250g']);
        $line = new PurchaseOrderLine([
            'ordered_qty' => 1,
            'uom_name' => 'BOX',
            'unit_price' => 45000,
            'tax_rate' => 0.11,
            'line_total' => 49950,
        ]);
        $line->setRelation('product', $product);

        $po = new PurchaseOrder([
            'po_number' => 'PO-202611-0099',
            'status' => 'APPROVED',
            'total_amount' => 49950,
        ]);
        $po->created_at = Carbon::parse('2026-11-26 13:40:00', 'UTC');
        $po->creator_signed_at = Carbon::parse('2026-11-26 13:40:00', 'UTC');
        $po->approved_at = Carbon::parse('2026-11-26 13:45:00', 'UTC');
        $po->setRelation('branch', $branch);
        $po->setRelation('supplier', $supplier);
        $po->setRelation('creator', $creator);
        $po->setRelation('approver', $approver);
        $po->setRelation('lines', new Collection([$line]));

        return [$tenant, $po];
    };

    $generator = new PurchaseOrderPdfGenerator;

    // Branch in WITA (Asia/Makassar = UTC+8)
    [$tenantWita, $poWita] = $makePoWithTimestamps('Asia/Makassar', 'Asia/Jakarta');
    $pdfWita = $generator->generate($tenantWita, $poWita);
    expect($pdfWita)->toContain('(26 Nov 2026, 21:40 WITA) Tj');
    expect($pdfWita)->toContain('(Digitally Signed | 26 Nov 2026, 21:40 WITA) Tj');
    expect($pdfWita)->toContain('(Approved | 26 Nov 2026, 21:45 WITA) Tj');
    expect($poWita->created_at->timezoneName)->toBe('UTC');
    expect($poWita->creator_signed_at->timezoneName)->toBe('UTC');
    expect($poWita->approved_at->timezoneName)->toBe('UTC');

    // Branch in WIT (Asia/Jayapura = UTC+9)
    [$tenantWit, $poWit] = $makePoWithTimestamps('Asia/Jayapura', 'Asia/Jakarta');
    $pdfWit = $generator->generate($tenantWit, $poWit);
    expect($pdfWit)->toContain('(26 Nov 2026, 22:40 WIT) Tj');
    expect($pdfWit)->toContain('(Approved | 26 Nov 2026, 22:45 WIT) Tj');

    // Null branch timezone falls back to tenant default_timezone (Asia/Makassar -> WITA)
    [$tenantFallback, $poTenantFallback] = $makePoWithTimestamps(null, 'Asia/Makassar');
    $pdfTenantFallback = $generator->generate($tenantFallback, $poTenantFallback);
    expect($pdfTenantFallback)->toContain('(26 Nov 2026, 21:40 WITA) Tj');

    // Null on both falls back to Asia/Jakarta (WIB = UTC+7)
    [$tenantDefault, $poDefault] = $makePoWithTimestamps(null, null);
    $pdfDefault = $generator->generate($tenantDefault, $poDefault);
    expect($pdfDefault)->toContain('(26 Nov 2026, 20:40 WIB) Tj');
});
