<?php

declare(strict_types=1);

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

function invTestLogin(mixed $test, string $email): void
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
 *   unit_id: string,
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   warehouse_email: string,
 *   bm_email: string
 * }
 */
function bootstrapInventoryExportWorkspace(mixed $test): array
{
    $taEmail = 'invexp.ta@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin Inv',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Inv Export',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'invexp-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Inv Export',
            'display_name' => 'Inv Export',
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
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF'],
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/onboarding/launch')->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update([
            'status' => 'ACTIVE',
            'subscription_tier' => 'ENTERPRISE',
        ]);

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
        ['Branch Manager JKT', 'invexp.bm@example.test', 'BRANCH_MANAGER', $branchAId],
        ['Warehouse JKT', 'invexp.wh@example.test', 'WAREHOUSE_STAFF', $branchAId],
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
        'unit_id' => $unitId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'warehouse_email' => 'invexp.wh@example.test',
        'bm_email' => 'invexp.bm@example.test',
    ];
}

it('exports CSV across all inventory and warehouse workspaces and renders transfer and opname PDFs', function (): void {
    $env = bootstrapInventoryExportWorkspace($this);

    invTestLogin($this, $env['warehouse_email']);

    // 1. Create product with formula-like name to test CSV injection sanitization
    $prodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'INV-CSV-01',
            'name' => '=HYPERLINK("https://evil.test","Kopi Susu 1L")',
            'base_uom' => 'Bottle',
            'default_sell_price' => 35000,
            'tax_rate' => 0.11,
        ]);
    $prodRes->assertStatus(201);
    $productId = (string) $prodRes->json('data.id');

    // Seed initial stock so transfer & opname can operate on real balances
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_a_id'])
        ->where('product_id', $productId)
        ->update(['on_hand_qty' => 25, 'avg_unit_cost' => 15000]);

    // 2. Create & dispatch Branch Transfer
    $trfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/transfers', [
            'origin_branch_id' => $env['branch_a_id'],
            'destination_branch_id' => $env['branch_b_id'],
            'transfer_scope' => 'INTERNAL_UNIT',
            'notes' => 'Transfer stok rutin',
            'lines' => [
                ['product_id' => $productId, 'requested_qty' => 5],
            ],
        ]);
    $trfRes->assertStatus(201);
    $transferId = (string) $trfRes->json('data.id');
    $transferNumber = (string) $trfRes->json('data.transfer_number');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/transfers/{$transferId}/dispatch")
        ->assertStatus(200);

    // 3. Create Stock Opname & record lines
    $opnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', [
            'branch_id' => $env['branch_a_id'],
            'notes' => 'Monthly audit',
        ]);
    $opnRes->assertStatus(201);
    $opnameId = (string) $opnRes->json('data.id');
    $opnameNumber = (string) $opnRes->json('data.opname_number');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [
                ['product_id' => $productId, 'counted_qty' => 18, 'notes' => '2 damaged'],
            ],
        ])
        ->assertStatus(200);

    // 4. Create Warehouse Bin & Batch (expiring within 15 days for expiry-alerts export)
    $binRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/warehouse/bins', [
            'branch_id' => $env['branch_a_id'],
            'bin_code' => 'A-01-01',
            'name' => 'Cold Storage Rack 1',
            'zone' => 'COLD',
        ]);
    $binRes->assertStatus(201);
    $binId = (string) $binRes->json('bin.id');

    $batchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/warehouse/batches/receive', [
            'branch_id' => $env['branch_a_id'],
            'product_id' => $productId,
            'bin_id' => $binId,
            'batch_number' => 'BATCH-CSV-001',
            'expiry_date' => now()->addDays(15)->toDateString(),
            'qty' => 10,
            'unit_cost' => 15000,
        ]);
    $batchRes->assertStatus(201);

    // Verify all 8 CSV exports
    $productsCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/products/export');
    $productsCsv->assertStatus(200);
    expect($productsCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $productsCsv->getContent())->toContain('sku,name,category_name');
    expect((string) $productsCsv->getContent())->toContain("'=HYPERLINK(");

    $movementsCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/movements/export');
    $movementsCsv->assertStatus(200);
    expect($movementsCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $movementsCsv->getContent())->toContain('occurred_at,branch_code,branch_name');
    expect((string) $movementsCsv->getContent())->toContain('INV-CSV-01');

    $doCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/delivery-orders/export');
    $doCsv->assertStatus(200);
    expect($doCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $doCsv->getContent())->toContain('do_number,so_number,branch_name');

    $trfCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/transfers/export');
    $trfCsv->assertStatus(200);
    expect($trfCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $trfCsv->getContent())->toContain('transfer_number,transfer_scope,status');
    expect((string) $trfCsv->getContent())->toContain($transferNumber);

    $opnCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/inventory/opnames/export');
    $opnCsv->assertStatus(200);
    expect($opnCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $opnCsv->getContent())->toContain('opname_number,branch_name,status');
    expect((string) $opnCsv->getContent())->toContain($opnameNumber);

    $binsCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/warehouse/bins/export?branch_id={$env['branch_a_id']}");
    $binsCsv->assertStatus(200);
    expect($binsCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $binsCsv->getContent())->toContain('bin_code,name,branch_name');
    expect((string) $binsCsv->getContent())->toContain('A-01-01');

    $batchesCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/warehouse/batches/export?branch_id={$env['branch_a_id']}");
    $batchesCsv->assertStatus(200);
    expect($batchesCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $batchesCsv->getContent())->toContain('batch_number,product_sku,product_name');
    expect((string) $batchesCsv->getContent())->toContain('BATCH-CSV-001');

    $expiryCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/warehouse/expiry-alerts/export?branch_id={$env['branch_a_id']}&days=90");
    $expiryCsv->assertStatus(200);
    expect($expiryCsv->headers->get('content-type'))->toContain('text/csv');
    expect((string) $expiryCsv->getContent())->toContain('batch_number,product_sku,product_name');
    expect((string) $expiryCsv->getContent())->toContain('BATCH-CSV-001');

    // Verify Transfer PDF and Opname PDF
    $trfPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/transfers/{$transferId}/pdf");
    $trfPdf->assertStatus(200);
    expect($trfPdf->headers->get('content-type'))->toContain('application/pdf');
    expect(substr((string) $trfPdf->getContent(), 0, 8))->toBe('%PDF-1.4');

    $opnPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/opnames/{$opnameId}/pdf");
    $opnPdf->assertStatus(200);
    expect($opnPdf->headers->get('content-type'))->toContain('application/pdf');
    expect(substr((string) $opnPdf->getContent(), 0, 8))->toBe('%PDF-1.4');

    // Verify 404 on unknown UUIDs
    $unknownId = Uuid::v7()->toRfc4122();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/transfers/{$unknownId}/pdf")
        ->assertStatus(404);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/opnames/{$unknownId}/pdf")
        ->assertStatus(404);
});
