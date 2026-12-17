<?php

declare(strict_types=1);

use App\Models\User;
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

function seedTenantForWarehouse(string $slug, string $email, string $tier = 'BUSINESS', string $status = 'ACTIVE'): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();
    $productId = RlsAndSodTestHarness::uuid7();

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
        'name' => 'Distribution BU',
        'unit_type' => 'RETAIL',
    ]);

    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'WH1',
        'name' => 'Central Warehouse',
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $userId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Warehouse Lead',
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

    DB::connection('pgsql_super_admin')->table('products')->insert([
        'id' => $productId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => 'MILK-1L',
        'name' => 'Fresh Milk 1L',
        'default_sell_price' => 25000,
    ]);

    $user = User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('warehouse-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'user_id' => $userId,
        'product_id' => $productId,
        'token' => $token,
    ];
}

it('enforces WAREHOUSE_ADVANCED entitlement gating for BASIC active tenants', function (): void {
    $ctx = seedTenantForWarehouse('wh-basic', 'basic@wh.test', 'BASIC', 'ACTIVE');

    $this->withToken($ctx['token'])
        ->getJson('/api/inventory/warehouse/overview')
        ->assertForbidden()
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN')
        ->assertJsonPath('module', 'WAREHOUSE_ADVANCED');

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $ctx['tenant_id'],
        'module_code' => 'WAREHOUSE_ADVANCED',
        'is_enabled' => true,
        'source' => 'ADDON_SUBSCRIPTION',
    ]);

    $this->withToken($ctx['token'])
        ->getJson('/api/inventory/warehouse/overview')
        ->assertOk()
        ->assertJsonPath('overview.active_bins', 0);
});

it('manages bins, receives batches, and allocates strictly by FEFO vs FIFO', function (): void {
    $ctx = seedTenantForWarehouse('wh-fefo', 'fefo@wh.test', 'BUSINESS', 'ACTIVE');
    $headers = ['Authorization' => "Bearer {$ctx['token']}"];

    // 1. Create bin A-01
    $binRes = $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/bins', [
            'branch_id' => $ctx['branch_id'],
            'bin_code' => 'A-01-R1',
            'name' => 'Cold Storage Rack 1',
            'zone' => 'COLD',
            'aisle' => 'A1',
            'rack' => 'R1',
            'level' => 'L1',
            'capacity_qty' => 500,
        ])
        ->assertCreated();
    $binId = (string) $binRes->json('bin.id');

    // 2. Receive Batch 1 (received FIRST, expires LATER: +90 days)
    $b1Res = $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/receive', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'bin_id' => $binId,
            'batch_number' => 'LOT-LATER-EXP',
            'manufactured_date' => now()->subDays(5)->toDateString(),
            'expiry_date' => now()->addDays(90)->toDateString(),
            'qty' => 20,
            'unit_cost' => 15000,
            'source_type' => 'GRN',
        ])
        ->assertCreated();
    $batch1Id = (string) $b1Res->json('batch.id');

    // Make Batch 1 clearly earlier in received_at for deterministic FIFO vs FEFO
    DB::connection('pgsql_super_admin')->table('inventory_batches')
        ->where('id', $batch1Id)
        ->update(['received_at' => now()->subDays(2)]);

    // 3. Receive Batch 2 (received SECOND, expires SOONER: +15 days)
    $b2Res = $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/receive', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'bin_id' => $binId,
            'batch_number' => 'LOT-SOON-EXP',
            'manufactured_date' => now()->subDays(2)->toDateString(),
            'expiry_date' => now()->addDays(15)->toDateString(),
            'qty' => 10,
            'unit_cost' => 15500,
            'source_type' => 'GRN',
        ])
        ->assertCreated();
    $batch2Id = (string) $b2Res->json('batch.id');

    // Product should now be flagged track_batch_expiry = true
    $tracked = DB::connection('pgsql_super_admin')->table('products')
        ->where('id', $ctx['product_id'])
        ->value('track_batch_expiry');
    expect((bool) $tracked)->toBeTrue();

    // 4. Dry-run FIFO for 15 units -> must pick LOT-LATER-EXP first (received earlier)
    $fifoPreview = $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/allocate', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'qty' => 15,
            'strategy' => 'FIFO',
            'dry_run' => true,
        ])
        ->assertOk();

    expect($fifoPreview->json('allocations.0.batch_number'))->toBe('LOT-LATER-EXP')
        ->and((float) $fifoPreview->json('allocations.0.allocated_qty'))->toBe(15.0);

    // 5. Execute FEFO for 14 units -> must deplete LOT-SOON-EXP (10) first, then take 4 from LOT-LATER-EXP
    $fefoExec = $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/allocate', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'qty' => 14,
            'strategy' => 'FEFO',
            'dry_run' => false,
            'reference_type' => 'SALES_DO',
        ])
        ->assertOk();

    expect($fefoExec->json('allocations.0.batch_number'))->toBe('LOT-SOON-EXP')
        ->and((float) $fefoExec->json('allocations.0.allocated_qty'))->toBe(10.0)
        ->and($fefoExec->json('allocations.1.batch_number'))->toBe('LOT-LATER-EXP')
        ->and((float) $fefoExec->json('allocations.1.allocated_qty'))->toBe(4.0);

    // Verify LOT-SOON-EXP is now DEPLETED and LOT-LATER-EXP has 16 left
    $b2Row = DB::connection('pgsql_super_admin')->table('inventory_batches')->where('id', $batch2Id)->first();
    $b1Row = DB::connection('pgsql_super_admin')->table('inventory_batches')->where('id', $batch1Id)->first();
    expect($b2Row->status)->toBe('DEPLETED')
        ->and((float) $b2Row->qty_on_hand)->toBe(0.0)
        ->and((float) $b1Row->qty_on_hand)->toBe(16.0);
});

it('supports bin-to-bin transfers, quarantine status, and expiry alert feed', function (): void {
    $ctx = seedTenantForWarehouse('wh-alerts', 'alerts@wh.test', 'BUSINESS', 'ACTIVE');
    $headers = ['Authorization' => "Bearer {$ctx['token']}"];

    $bin1Id = (string) $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/bins', [
            'branch_id' => $ctx['branch_id'],
            'bin_code' => 'Z1-01',
            'name' => 'Zone 1 Bin 1',
        ])->assertCreated()->json('bin.id');

    $bin2Id = (string) $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/bins', [
            'branch_id' => $ctx['branch_id'],
            'bin_code' => 'Z2-01',
            'name' => 'Zone 2 Quarantine',
        ])->assertCreated()->json('bin.id');

    // Receive an already-expired batch and a critical (10d) batch
    $expiredBatchId = (string) $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/receive', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'bin_id' => $bin1Id,
            'batch_number' => 'LOT-OLD',
            'expiry_date' => now()->subDays(3)->toDateString(),
            'qty' => 5,
        ])->assertCreated()->json('batch.id');

    $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson('/api/inventory/warehouse/batches/receive', [
            'branch_id' => $ctx['branch_id'],
            'product_id' => $ctx['product_id'],
            'bin_id' => $bin1Id,
            'batch_number' => 'LOT-CRIT',
            'expiry_date' => now()->addDays(10)->toDateString(),
            'qty' => 12,
        ])->assertCreated();

    // Transfer expired batch to bin2 and mark QUARANTINE
    $this->withHeaders($headers + ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()])
        ->postJson("/api/inventory/warehouse/batches/{$expiredBatchId}/transfer-bin", [
            'to_bin_id' => $bin2Id,
            'notes' => 'Move expired lot to quarantine zone',
        ])->assertOk()->assertJsonPath('batch.bin_id', $bin2Id);

    $this->withHeaders($headers)
        ->patchJson("/api/inventory/warehouse/batches/{$expiredBatchId}/status", [
            'status' => 'QUARANTINE',
            'notes' => 'Pending write-off approval',
        ])->assertOk()->assertJsonPath('batch.status', 'QUARANTINE');

    // Expiry alerts feed returns both batches ordered by expiry_date ASC
    $alerts = $this->withHeaders($headers)
        ->getJson('/api/inventory/warehouse/expiry-alerts?days=60')
        ->assertOk()
        ->json('alerts');

    expect($alerts)->toHaveCount(2)
        ->and($alerts[0]['batch_number'])->toBe('LOT-OLD')
        ->and($alerts[0]['severity'])->toBe('EXPIRED')
        ->and($alerts[1]['batch_number'])->toBe('LOT-CRIT')
        ->and($alerts[1]['severity'])->toBe('CRITICAL_30D');

    // Movements feed logs IN + BIN_TRANSFER
    $movements = $this->withHeaders($headers)
        ->getJson("/api/inventory/warehouse/movements?batch_id={$expiredBatchId}")
        ->assertOk()
        ->json('movements');

    expect($movements)->toHaveCount(2)
        ->and($movements[0]['movement_type'])->toBe('BIN_TRANSFER')
        ->and($movements[0]['from_bin_code'])->toBe('Z1-01')
        ->and($movements[0]['to_bin_code'])->toBe('Z2-01');
});

it('enforces FORCE RLS isolation across tenants for warehouse bins and batches', function (): void {
    $tenantA = seedTenantForWarehouse('wh-rls-a', 'a@wh-rls.test', 'BUSINESS', 'ACTIVE');
    $tenantB = seedTenantForWarehouse('wh-rls-b', 'b@wh-rls.test', 'BUSINESS', 'ACTIVE');

    $this->withHeaders([
        'Authorization' => "Bearer {$tenantA['token']}",
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ])->postJson('/api/inventory/warehouse/bins', [
        'branch_id' => $tenantA['branch_id'],
        'bin_code' => 'SECRET-BIN',
        'name' => 'Tenant A Secret Rack',
    ])->assertCreated();

    $this->withToken($tenantB['token'])
        ->getJson('/api/inventory/warehouse/bins')
        ->assertOk()
        ->assertJsonCount(0, 'bins');

    $this->withToken($tenantB['token'])
        ->getJson('/api/inventory/warehouse/batches')
        ->assertOk()
        ->assertJsonCount(0, 'batches');
});
