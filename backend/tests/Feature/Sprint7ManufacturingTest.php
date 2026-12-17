<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function seedTenantForMfg(string $slug, string $email, string $tier = 'BUSINESS', string $status = 'ACTIVE'): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => "PT {$slug}",
        'display_name' => $slug,
        'slug' => $slug,
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => $tier,
        'status' => $status,
    ]);

    DB::connection('pgsql_super_admin')->table('business_units')->insert([
        'id' => $buId,
        'tenant_id' => $tenantId,
        'name' => 'Manufacturing BU',
        'unit_type' => 'MANUFACTURING',
    ]);

    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'MFG1',
        'name' => 'Factory Cikarang',
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $userId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Plant Manager',
        'email' => $email,
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);

    $roleId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('roles')->insert([
        'id' => $roleId,
        'tenant_id' => $tenantId,
        'code' => 'TENANT_ADMIN',
        'name' => 'Tenant Admin',
        'is_built_in' => true,
        'base_built_in_code' => 'TENANT_ADMIN',
    ]);

    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'tenant_id' => $tenantId,
        'role_id' => $roleId,
        'user_id' => $userId,
    ]);

    $fgId = RlsAndSodTestHarness::uuid7();
    $rmFlourId = RlsAndSodTestHarness::uuid7();
    $rmSugarId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('products')->insert([
        [
            'id' => $fgId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'sku' => 'FG-CAKE-01',
            'name' => 'Artisan Cake Box',
            'base_uom' => 'Box',
            'is_stock_tracked' => true,
        ],
        [
            'id' => $rmFlourId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'sku' => 'RM-FLOUR',
            'name' => 'Organic Flour 1kg',
            'base_uom' => 'Kg',
            'is_stock_tracked' => true,
        ],
        [
            'id' => $rmSugarId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'sku' => 'RM-SUGAR',
            'name' => 'Refined Sugar 1kg',
            'base_uom' => 'Kg',
            'is_stock_tracked' => true,
        ],
    ]);

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')->insert([
        [
            'id' => RlsAndSodTestHarness::uuid7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $rmFlourId,
            'on_hand_qty' => '50.0000',
            'avg_unit_cost' => '20000.0000',
        ],
        [
            'id' => RlsAndSodTestHarness::uuid7(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $rmSugarId,
            'on_hand_qty' => '30.0000',
            'avg_unit_cost' => '15000.0000',
        ],
    ]);

    $user = User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('mfg-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'user_id' => $userId,
        'fg_id' => $fgId,
        'rm_flour_id' => $rmFlourId,
        'rm_sugar_id' => $rmSugarId,
        'token' => $token,
    ];
}

it('enforces plan and entitlement gating for Manufacturing add-on', function (): void {
    $basic = seedTenantForMfg('basic-mfg', 'basic@mfg.test', 'BASIC', 'ACTIVE');

    $this->withToken($basic['token'])
        ->getJson('/api/manufacturing/boms')
        ->assertForbidden()
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN')
        ->assertJsonPath('module', 'MANUFACTURING_BOM_WO');

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $basic['tenant_id'],
        'module_code' => 'MANUFACTURING_BOM_WO',
        'is_enabled' => true,
        'source' => 'ADDON_SUBSCRIPTION',
        'is_sample_data' => false,
    ]);

    $this->withToken($basic['token'])
        ->getJson('/api/manufacturing/boms')
        ->assertOk()
        ->assertJsonPath('boms', []);
});

it('executes full BOM, Work Order, material consumption, FG receipt, and costing journals', function (): void {
    $ctx = seedTenantForMfg('biz-mfg', 'plant@mfg.test', 'BUSINESS', 'ACTIVE');

    // 1. Create BOM
    $bomRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/manufacturing/boms', [
            'branch_id' => $ctx['branch_id'],
            'bom_code' => 'BOM-CAKE-01',
            'name' => 'Artisan Cake Recipe',
            'finished_product_id' => $ctx['fg_id'],
            'output_qty' => 10,
            'standard_overhead_cost' => 50000,
            'standard_labor_cost' => 100000,
            'items' => [
                ['component_product_id' => $ctx['rm_flour_id'], 'qty_required' => 10, 'scrap_pct' => 0],
                ['component_product_id' => $ctx['rm_sugar_id'], 'qty_required' => 5, 'scrap_pct' => 0],
            ],
        ]);
    $bomRes->assertCreated();
    $bomId = (string) $bomRes->json('bom.id');
    expect($bomRes->json('bom.version'))->toBe(1);
    expect($bomRes->json('bom.items'))->toHaveCount(2);

    // 2. Create & Release Work Order
    $woRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/manufacturing/work-orders', [
            'bom_id' => $bomId,
            'planned_qty' => 10,
            'scheduled_date' => '2026-12-05',
        ]);
    $woRes->assertCreated();
    $woId = (string) $woRes->json('work_order.id');
    expect($woRes->json('work_order.status'))->toBe('DRAFT');

    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/manufacturing/work-orders/{$woId}/release")
        ->assertOk()
        ->assertJsonPath('work_order.status', 'RELEASED');

    // 3. Reject excessive consumption (> on_hand)
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/manufacturing/work-orders/{$woId}/consume", [
            'lines' => [
                ['component_product_id' => $ctx['rm_flour_id'], 'qty' => 999],
            ],
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'INSUFFICIENT_RAW_MATERIAL');

    // 4. Consume raw materials: 10 * 20,000 + 5 * 15,000 = 275,000
    $consumeRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/manufacturing/work-orders/{$woId}/consume", [
            'lines' => [
                ['component_product_id' => $ctx['rm_flour_id'], 'qty' => 10],
                ['component_product_id' => $ctx['rm_sugar_id'], 'qty' => 5],
            ],
        ]);
    $consumeRes->assertOk()
        ->assertJsonPath('work_order.status', 'IN_PROGRESS')
        ->assertJsonPath('work_order.total_material_cost', 275000);

    $issueJeId = (string) $consumeRes->json('journal_entry_id');
    expect($issueJeId)->not->toBeEmpty();

    // Verify raw material stock deducted
    $flourQty = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('product_id', $ctx['rm_flour_id'])
        ->value('on_hand_qty');
    expect($flourQty)->toBe(40.0);

    // 5. Receive FG output: 8 good + 2 scrap = 10 total; total cost = 275k + 50k + 100k = 425k
    // Scrap = 2/10 * 425k = 85k; FG = 340k; unit_cost = 340k / 8 = 42,500
    $outputRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/manufacturing/work-orders/{$woId}/receive-output", [
            'good_qty' => 8,
            'scrap_qty' => 2,
            'complete_work_order' => true,
        ]);
    $outputRes->assertOk()
        ->assertJsonPath('work_order.status', 'COMPLETED')
        ->assertJsonPath('work_order.completed_qty', 8)
        ->assertJsonPath('work_order.scrap_qty', 2)
        ->assertJsonPath('work_order.total_fg_cost', 340000)
        ->assertJsonPath('work_order.total_scrap_cost', 85000)
        ->assertJsonPath('unit_cost', 42500);

    // Verify FG stock added at 42,500 moving average
    $fgStock = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('product_id', $ctx['fg_id'])
        ->first();
    expect((float) $fgStock->on_hand_qty)->toBe(8.0);
    expect((float) $fgStock->avg_unit_cost)->toBe(42500.0);

    // Verify costing journal balances and hits WIP (1132), Inventory (1130), Scrap (5104), Overhead Applied (5105)
    $outputJeId = (string) $outputRes->json('journal_entry_id');
    $jeLines = DB::connection('pgsql_super_admin')->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $outputJeId)
        ->get(['c.code', 'l.debit', 'l.credit']);

    expect((float) $jeLines->sum('debit'))->toBe(425000.0);
    expect((float) $jeLines->sum('credit'))->toBe(425000.0);
    expect($jeLines->pluck('code')->all())->toContain(
        SystemCoaCatalog::INVENTORY,
        SystemCoaCatalog::MANUFACTURING_SCRAP_EXPENSE,
        SystemCoaCatalog::WORK_IN_PROCESS,
        SystemCoaCatalog::MANUFACTURING_OVERHEAD_APPLIED,
    );
});

it('isolates Manufacturing BOMs and Work Orders across tenants via FORCE RLS', function (): void {
    $tenantA = seedTenantForMfg('mfg-alpha', 'alpha@mfg.test', 'BUSINESS', 'ACTIVE');
    $tenantB = seedTenantForMfg('mfg-beta', 'beta@mfg.test', 'BUSINESS', 'ACTIVE');

    $bomRes = $this->withToken($tenantA['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/manufacturing/boms', [
            'branch_id' => $tenantA['branch_id'],
            'bom_code' => 'BOM-ALPHA-01',
            'name' => 'Alpha Secret Formula',
            'finished_product_id' => $tenantA['fg_id'],
            'output_qty' => 1,
            'items' => [
                ['component_product_id' => $tenantA['rm_flour_id'], 'qty_required' => 2],
            ],
        ]);
    $bomRes->assertCreated();

    $this->withToken($tenantB['token'])
        ->getJson('/api/manufacturing/boms')
        ->assertOk()
        ->assertJsonCount(0, 'boms');
});
