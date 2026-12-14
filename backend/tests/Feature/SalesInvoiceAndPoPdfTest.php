<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function makePdfTestPngLogoDataUrl(): string
{
    $img = imagecreatetruecolor(240, 80);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    $color = imagecolorallocatealpha($img, 36, 48, 128, 0);
    imagefilledrectangle($img, 0, 0, 239, 79, $color);

    ob_start();
    imagepng($img);
    $binary = (string) ob_get_clean();
    imagedestroy($img);

    return 'data:image/png;base64,'.base64_encode($binary);
}

function pdfTestLoginAs(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])
            ->assertStatus(200);
    }
}

it('embeds brand header, branch address, and logo in PO and Sales Invoice PDFs with branch authorization', function (): void {
    $taEmail = 'pdf.ta@example.test';
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Sumber Niaga',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Sumber Niaga',
        ]);
    $signup->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = 'pdf-'.substr($tenantId, 0, 6);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Sumber Niaga',
            'display_name' => 'PT Sumber Niaga',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Kopi Retail Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'SALES_STAFF', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update([
            'status' => 'ACTIVE',
            'subscription_tier' => 'BUSINESS',
        ]);

    $taMfaSecret = app(TotpService::class)->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update([
            'is_mfa_enabled' => true,
            'mfa_secret' => $taMfaSecret,
        ]);

    // Update Branch A address & phone
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branchAId}", [
            'address' => 'Jl. Jend. Sudirman Kav. 88, Jakarta',
            'phone_number' => '021-5550199',
        ])
        ->assertStatus(200);

    // Create Branch B for cross-branch 403 check
    $branchBRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($roleIdsByCode): void {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    };

    $whEmail = 'pdf.wh@example.test';
    $poEmail = 'pdf.po@example.test';
    $salesEmail = 'pdf.sales@example.test';
    $accAEmail = 'pdf.acca@example.test';
    $accBEmail = 'pdf.accb@example.test';

    $createMember('WH Jakarta', $whEmail, 'WAREHOUSE_STAFF', $branchAId);
    $createMember('Purchasing Jakarta', $poEmail, 'PURCHASING', $branchAId);
    $createMember('Sales Jakarta', $salesEmail, 'SALES_STAFF', $branchAId);
    $createMember('Accountant Jakarta', $accAEmail, 'ACCOUNTANT', $branchAId);
    $createMember('Accountant Bandung', $accBEmail, 'ACCOUNTANT', $branchBId);

    // Create product, supplier, and PO on Branch A
    pdfTestLoginAs($this, $whEmail);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'KPI-PDF-01',
            'name' => 'Kopi Arabika Aceh',
            'base_uom' => 'Pack',
            'default_sell_price' => 120000,
            'tax_rate' => 0.11,
        ])
        ->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    pdfTestLoginAs($this, $poEmail);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-PDF-01',
            'name' => 'PT Kopi Nusantara',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Sudirman No. 1, Jakarta',
        ])
        ->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    $poRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [
                ['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 50000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    $poId = (string) $poRes->json('data.id');

    // 1. PO PDF without logo -> monogram fallback, no /ImBrandLogo XObject
    $poPdfNoLogoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$poId}/pdf");
    $poPdfNoLogoRes->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');
    $poPdfNoLogo = (string) $poPdfNoLogoRes->getContent();
    expect($poPdfNoLogo)->toStartWith('%PDF-1.4')
        ->and($poPdfNoLogo)->toContain('%%EOF')
        ->and($poPdfNoLogo)->toContain('(PT Sumber Niaga) Tj')
        ->and($poPdfNoLogo)->toContain('(Jl. Jend. Sudirman Kav. 88, Jakarta) Tj')
        ->and($poPdfNoLogo)->toContain('(Tel: 021-5550199) Tj')
        ->and($poPdfNoLogo)->not->toContain('/ImBrandLogo');

    // Upload unit brand_name and logo as Tenant Admin
    $logoDataUrl = makePdfTestPngLogoDataUrl();
    pdfTestLoginAs($this, $taEmail, $taMfaSecret);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/units/{$unitId}", [
            'brand_name' => 'Kopi Sumber',
            'logo_data_url' => $logoDataUrl,
        ])
        ->assertStatus(200)
        ->assertJsonPath('business_unit.brand_name', 'Kopi Sumber');

    // 2. PO index & PO PDF with unit logo -> embeds /ImBrandLogo Do + brand + legal subtitle
    pdfTestLoginAs($this, $poEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/purchasing/orders')
        ->assertStatus(200)
        ->assertJsonPath('data.0.brand_name', 'Kopi Sumber')
        ->assertJsonPath('data.0.legal_name', 'PT Sumber Niaga')
        ->assertJsonPath('data.0.show_legal_subtitle', true)
        ->assertJsonPath('data.0.branch_address', 'Jl. Jend. Sudirman Kav. 88, Jakarta');

    $poPdfWithLogoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/orders/{$poId}/pdf");
    $poPdfWithLogoRes->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');
    $poPdfWithLogo = (string) $poPdfWithLogoRes->getContent();
    expect($poPdfWithLogo)->toStartWith('%PDF-1.4')
        ->and($poPdfWithLogo)->toContain('/ImBrandLogo Do')
        ->and($poPdfWithLogo)->toContain('(Kopi Sumber) Tj')
        ->and($poPdfWithLogo)->toContain('(PT Sumber Niaga) Tj')
        ->and($poPdfWithLogo)->toContain('(Jl. Jend. Sudirman Kav. 88, Jakarta) Tj');

    // Create customer & Sales Invoice on Branch A
    pdfTestLoginAs($this, $salesEmail);
    $custRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-PDF-01',
            'name' => 'Kafe Nusantara Jaya',
            'pic_name' => 'Budi Santoso',
            'address' => 'Jl. Kemang Raya No. 12, Jakarta',
            'phone_number' => '081299988877',
            'contact_email' => 'billing@kafenusantara.test',
            'tax_id_npwp' => '02.345.678.9-012.000',
            'payment_terms_days' => 30,
        ])
        ->assertStatus(201);
    $customerId = (string) $custRes->json('data.id');

    pdfTestLoginAs($this, $accAEmail);
    $invRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'customer_id' => $customerId,
            'due_date' => now()->addDays(30)->toDateString(),
            'tax_invoice_no' => '010.000-26.00009999',
            'notes' => 'Mohon transfer ke rekening BCA Kopi Sumber.',
            'lines' => [
                [
                    'product_id' => $productId,
                    'description' => 'Kopi Arabika Aceh Roast 1Kg',
                    'qty' => 4,
                    'unit_price' => 120000,
                    'tax_rate' => 0.11,
                ],
            ],
        ])
        ->assertStatus(201);
    $invoiceId = (string) $invRes->json('data.id');
    $invoiceNumber = (string) $invRes->json('data.invoice_number');

    // Verify enriched /api/sales/invoices payload
    $invIndexRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/invoices');
    $invIndexRes->assertStatus(200)
        ->assertJsonPath('data.0.branch_code', 'JKT-01')
        ->assertJsonPath('data.0.branch_address', 'Jl. Jend. Sudirman Kav. 88, Jakarta')
        ->assertJsonPath('data.0.branch_phone', '021-5550199')
        ->assertJsonPath('data.0.brand_name', 'Kopi Sumber')
        ->assertJsonPath('data.0.legal_name', 'PT Sumber Niaga')
        ->assertJsonPath('data.0.show_legal_subtitle', true)
        ->assertJsonPath('data.0.customer_code', 'CUST-PDF-01')
        ->assertJsonPath('data.0.customer_address', 'Jl. Kemang Raya No. 12, Jakarta')
        ->assertJsonPath('data.0.customer_phone', '081299988877')
        ->assertJsonPath('data.0.customer_email', 'billing@kafenusantara.test')
        ->assertJsonPath('data.0.customer_npwp', '02.345.678.9-012.000')
        ->assertJsonPath('data.0.notes', 'Mohon transfer ke rekening BCA Kopi Sumber.');
    expect((string) $invIndexRes->json('data.0.logo_data_url'))->toStartWith('data:image/png;base64,');

    // 3. Sales Invoice PDF returns 200 application/pdf with brand, branch address, logo & invoice details
    $invPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/invoices/{$invoiceId}/pdf");
    $invPdfRes->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');
    $invPdf = (string) $invPdfRes->getContent();
    expect($invPdf)->toStartWith('%PDF-1.4')
        ->and($invPdf)->toContain('%%EOF')
        ->and($invPdf)->toContain('/ImBrandLogo Do')
        ->and($invPdf)->toContain('(SALES INVOICE) Tj')
        ->and($invPdf)->toContain("({$invoiceNumber}) Tj")
        ->and($invPdf)->toContain('(Kopi Sumber) Tj')
        ->and($invPdf)->toContain('(PT Sumber Niaga) Tj')
        ->and($invPdf)->toContain('(Jl. Jend. Sudirman Kav. 88, Jakarta) Tj')
        ->and($invPdf)->toContain('(Kafe Nusantara Jaya) Tj')
        ->and($invPdf)->toContain('(PIC / Attn: Budi Santoso) Tj')
        ->and($invPdf)->not->toContain('[CUST-PDF-01]')
        ->and($invPdf)->not->toContain('(Status:');

    // 4. Cross-branch staff receives 404 INVOICE_NOT_FOUND (S-02 scoped lookup prevents UUID existence oracle)
    pdfTestLoginAs($this, $accBEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/pdf")
        ->assertNotFound()
        ->assertJsonPath('error', 'INVOICE_NOT_FOUND');
});
