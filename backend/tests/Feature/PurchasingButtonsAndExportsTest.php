<?php

declare(strict_types=1);

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function buttonsTestLogin(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(200);
}

/**
 * @return array{
 *   tenant_id: string,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   purchasing_email: string,
 *   bm_email: string,
 *   warehouse_a_email: string
 * }
 */
function bootstrapPurchasingButtonsWorkspace(mixed $test): array
{
    $taEmail = 'pbtn.ta@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin Buttons',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Purchasing Buttons',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'pbtn-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Purchasing Buttons',
            'display_name' => 'Purchasing Buttons',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', ['name' => 'Retail Unit', 'unit_type' => 'RETAIL']);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/onboarding/launch')->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    foreach ([
        ['Branch Manager JKT', 'pbtn.bm@example.test', 'BRANCH_MANAGER', $branchAId],
        ['Purchasing JKT', 'pbtn.po@example.test', 'PURCHASING', $branchAId],
        ['Warehouse JKT', 'pbtn.wh@example.test', 'WAREHOUSE_STAFF', $branchAId],
    ] as [$name, $email, $roleCode, $branchId]) {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    }

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'purchasing_email' => 'pbtn.po@example.test',
        'bm_email' => 'pbtn.bm@example.test',
        'warehouse_a_email' => 'pbtn.wh@example.test',
    ];
}

it('supports Purchasing CSV exports, PO closing, GRN & Bill PDFs, and Supplier Bill attachments', function (): void {
    Storage::fake('local');
    $env = bootstrapPurchasingButtonsWorkspace($this);

    buttonsTestLogin($this, $env['warehouse_a_email']);
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'BTN-ITEM-01',
            'name' => 'Gula Aren 1Kg',
            'base_uom' => 'Pack',
            'default_sell_price' => 45000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    buttonsTestLogin($this, $env['purchasing_email']);
    $supRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/suppliers', [
            'code' => 'SUP-BTN',
            'name' => '=HYPERLINK("https://evil.test","PT Aren")',
            'pic_name' => 'Siti',
            'address' => 'Jl. Merdeka No. 1',
        ]);
    $supRes->assertStatus(201);
    $supplierId = (string) $supRes->json('data.id');

    // Draft PO cannot be closed yet
    $poRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'supplier_id' => $supplierId,
            'lines' => [['product_id' => $productId, 'ordered_qty' => 5, 'unit_price' => 30000, 'tax_rate' => 0.11]],
        ]);
    $poRes->assertStatus(201);
    $poId = (string) $poRes->json('data.id');
    $poLineId = (string) $poRes->json('data.lines.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/close")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PO_NOT_CLOSEABLE');

    $submitPo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/submit");
    $submitPo->assertStatus(200);
    $approvalId = (string) $submitPo->json('approval_item_id');

    buttonsTestLogin($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    // Warehouse records GRN and downloads GRN PDF
    buttonsTestLogin($this, $env['warehouse_a_email']);
    $grnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/grn', [
            'purchase_order_id' => $poId,
            'vendor_delivery_no' => 'SJ-001',
            'lines' => [['purchase_order_line_id' => $poLineId, 'received_qty' => 3]],
        ]);
    $grnRes->assertStatus(201);
    $grnId = (string) $grnRes->json('data.id');

    $grnPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/grn/{$grnId}/pdf");
    $grnPdf->assertStatus(200);
    expect($grnPdf->headers->get('content-type'))->toContain('application/pdf');
    expect(substr((string) $grnPdf->getContent(), 0, 8))->toBe('%PDF-1.4');

    // Purchasing creates Supplier Bill while PO is PARTIALLY_RECEIVED, uploads/downloads attachment, downloads Bill PDF, then closes PO
    buttonsTestLogin($this, $env['purchasing_email']);
    $billRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'supplier_id' => $supplierId,
            'purchase_order_id' => $poId,
            'vendor_invoice_no' => 'INV-BTN-001',
            'due_date' => '2026-12-31',
            'lines' => [
                ['purchase_order_line_id' => $poLineId, 'product_id' => $productId, 'description' => 'Gula Aren 1Kg', 'qty' => 3, 'unit_price' => 30000, 'tax_rate' => 0.11],
            ],
        ]);
    $billRes->assertStatus(201);
    $billId = (string) $billRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/purchasing/orders/{$poId}/close")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CLOSED');

    // Invalid mime rejected
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->post("https://app.japra.com/api/purchasing/bills/{$billId}/attachment", [
            'attachment' => UploadedFile::fake()->create('malware.exe', 10, 'application/x-msdownload'),
        ])
        ->assertStatus(422);

    // Valid PDF upload + download
    $uploadRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->post("https://app.japra.com/api/purchasing/bills/{$billId}/attachment", [
            'attachment' => UploadedFile::fake()->create('vendor-invoice.pdf', 32, 'application/pdf'),
        ]);
    $uploadRes->assertStatus(200);
    expect($uploadRes->json('data.attachment_key'))->not->toBeEmpty();

    $downloadAtt = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/bills/{$billId}/attachment");
    $downloadAtt->assertStatus(200);

    $billPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/purchasing/bills/{$billId}/pdf");
    $billPdf->assertStatus(200);
    expect($billPdf->headers->get('content-type'))->toContain('application/pdf');
    expect(substr((string) $billPdf->getContent(), 0, 8))->toBe('%PDF-1.4');

    // CSV Exports (Suppliers, POs, Bills as Purchasing; GRNs as BM)
    $supCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/purchasing/suppliers/export');
    $supCsv->assertStatus(200);
    expect($supCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $supCsv->getContent())->toContain("'=HYPERLINK(");

    $poCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/purchasing/orders/export');
    $poCsv->assertStatus(200);
    expect((string) $poCsv->getContent())->toContain('po_number,branch_name');

    $billCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/purchasing/bills/export');
    $billCsv->assertStatus(200);
    expect((string) $billCsv->getContent())->toContain('INV-BTN-001');

    buttonsTestLogin($this, $env['bm_email']);
    $grnCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/purchasing/grn/export');
    $grnCsv->assertStatus(200);
    expect((string) $grnCsv->getContent())->toContain('SJ-001');
});
