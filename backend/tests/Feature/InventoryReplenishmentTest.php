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

function repLogin(mixed $test, string $email): void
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

it('computes replenishment shortfalls with incoming POs and generates draft PR and draft branch transfer', function (): void {
    $taEmail = 'ta.rep@example.test';
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Reorder',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Reorder Test',
        ]);
    $signup->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Reorder Test',
            'display_name' => 'Reorder Test',
            'slug' => 'rep-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', ['name' => 'Retail Unit', 'unit_type' => 'RETAIL']);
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
    $branchJkt = (string) $step3->json('branch.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF'],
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
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS', 'sod_profile' => 'STRICT']);

    $branchBRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Gudang Pusat',
            'code' => 'GDG-01',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchCentral = (string) $branchBRes->json('branch.id');

    $rolesRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIds = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $whEmail = 'wh.rep@example.test';
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Warehouse JKT',
            'credential_method' => 'EMAIL',
            'email' => $whEmail,
            'branch_id' => $branchJkt,
            'role_ids' => [$roleIds['WAREHOUSE_STAFF']],
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(201);

    repLogin($this, $whEmail);

    $p1 = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'REP-LOW-01',
            'name' => 'Susu UHT 1L',
            'base_uom' => 'Carton',
            'default_sell_price' => 25000,
        ])->json('data.id');

    $p2 = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => 'REP-COV-02',
            'name' => 'Sirup Vanilla',
            'base_uom' => 'Bottle',
            'default_sell_price' => 85000,
        ])->json('data.id');

    // JKT: p1 has 2 on hand, min_reorder 10 -> LOW (shortfall 8); Central has 50 on hand (surplus)
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $branchJkt)
        ->where('product_id', $p1)
        ->update(['on_hand_qty' => '2.0000', 'min_reorder_level' => '10.0000', 'avg_unit_cost' => '18000.0000']);

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')->updateOrInsert(
        ['tenant_id' => $tenantId, 'branch_id' => $branchCentral, 'product_id' => $p1],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'on_hand_qty' => '50.0000',
            'committed_qty' => '0.0000',
            'in_transit_qty' => '0.0000',
            'min_reorder_level' => '10.0000',
            'avg_unit_cost' => '18000.0000',
            'updated_at' => now(),
        ],
    );

    // JKT: p2 has 3 on hand, min_reorder 10, but incoming APPROVED PO has 12 -> COVERED_BY_INCOMING
    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('branch_id', $branchJkt)
        ->where('product_id', $p2)
        ->update(['on_hand_qty' => '3.0000', 'min_reorder_level' => '10.0000', 'avg_unit_cost' => '60000.0000']);

    $supplierId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('suppliers')->insert([
        'id' => $supplierId,
        'tenant_id' => $tenantId,
        'code' => 'SUP-REP',
        'name' => 'PT Supplier Susu',
        'created_at' => now(),
    ]);

    $poId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('purchase_orders')->insert([
        'id' => $poId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchJkt,
        'supplier_id' => $supplierId,
        'po_number' => 'PO-REP-001',
        'status' => 'APPROVED',
        'total_amount' => '720000.0000',
        'created_by' => DB::connection('pgsql_super_admin')->table('users')->where('email', $whEmail)->value('id'),
        'created_at' => now(),
    ]);

    DB::connection('pgsql_super_admin')->table('purchase_order_lines')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'purchase_order_id' => $poId,
        'product_id' => $p2,
        'uom_name' => 'Bottle',
        'conversion_to_base' => '1.0000',
        'ordered_qty' => '12.0000',
        'received_qty' => '0.0000',
        'unit_price' => '60000.0000',
        'line_total' => '720000.0000',
        'created_at' => now(),
    ]);

    $listRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/inventory/replenishment?branch_id={$branchJkt}&status=ALL");
    $listRes->assertStatus(200);
    $rows = collect($listRes->json('data'))->keyBy('product_id');

    expect($rows[$p1]['status'])->toBe('LOW')
        ->and((float) $rows[$p1]['shortfall_qty'])->toBe(8.0)
        ->and($rows[$p1]['surplus_branches'][0]['branch_id'])->toBe($branchCentral)
        ->and($rows[$p2]['status'])->toBe('COVERED_BY_INCOMING')
        ->and((float) $rows[$p2]['incoming_po_qty'])->toBe(12.0);

    // Generate Draft PR
    $prRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/replenishment/draft-pr', [
            'branch_id' => $branchJkt,
            'priority' => 'HIGH',
            'items' => [
                ['product_id' => $p1, 'qty' => 8],
            ],
        ]);
    $prRes->assertStatus(201);
    expect($prRes->json('data.status'))->toBe('DRAFT')
        ->and((string) $prRes->json('data.pr_number'))->toStartWith('PR-');

    // Generate Draft Branch Transfer from Central to JKT
    $trfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/replenishment/draft-transfer', [
            'branch_id' => $branchJkt,
            'source_branch_id' => $branchCentral,
            'items' => [
                ['product_id' => $p1, 'qty' => 8],
            ],
        ]);
    $trfRes->assertStatus(201);
    expect($trfRes->json('data.status'))->toBe('DRAFT')
        ->and((string) $trfRes->json('data.transfer_number'))->toStartWith('TRF-');

    // CSV export
    $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/inventory/replenishment/export?branch_id={$branchJkt}");
    $csvRes->assertStatus(200);
    expect((string) $csvRes->getContent())->toContain('REP-LOW-01');
});
