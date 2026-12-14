<?php

declare(strict_types=1);

use App\Models\BranchProductStock;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function paidDoEnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function paidDoLoginAs(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);
    $test->flushSession();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();
}

/**
 * @return array{tenant_id: string, branch_id: string, sales_email: string, bm_email: string, warehouse_email: string, customer_id: string, product_id: string}
 */
function paidDoBootstrapWorkspace(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-paiddo-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT Paid DO Test {$run}",
            'full_name' => 'Admin Paid DO',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'paiddo-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT Paid DO Test {$run}",
            'display_name' => "PT Paid DO Test {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $buId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk()
        ->json('business_unit.id');

    $branchId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk()
        ->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE', 'INVENTORY'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'WAREHOUSE_STAFF'],
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', [
            'preset' => 'MODERATE',
        ])
        ->assertOk();

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $salesRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'SALES_STAFF')->firstOrFail();
    $bmRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'BRANCH_MANAGER')->firstOrFail();
    $whRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'WAREHOUSE_STAFF')->firstOrFail();

    $salesEmail = "sales-paiddo-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales Paid DO',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $bmEmail = "bm-paiddo-{$run}@japra-test.id";
    $bmUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'BM Paid DO',
        'email' => $bmEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $bmUser->roles()->attach($bmRole->id, ['tenant_id' => $tenantId]);

    $whEmail = "wh-paiddo-{$run}@japra-test.id";
    $whUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Warehouse Paid DO',
        'email' => $whEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $whUser->roles()->attach($whRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-PDO-01',
        'name' => 'PT Customer Paid DO',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@paiddo.test',
        'phone_number' => '081234567890',
        'address' => 'Jl. Sudirman No. 1',
        'tax_id_npwp' => '01.234.567.8-901.000',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => 'SKU-PDO-01',
        'name' => 'Espresso Blend 1kg',
        'category' => 'GOODS',
        'base_uom' => 'PACK',
        'cost_price' => '100000.0000',
        'sell_price' => '220000.0000',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    BranchProductStock::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $product->id,
        'on_hand_qty' => '10.0000',
        'committed_qty' => '0.0000',
        'in_transit_qty' => '0.0000',
        'avg_unit_cost' => '100000.0000',
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'warehouse_email' => $whEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
    ];
}

it('lists and dispatches PARTIALLY_PAID sales orders without regressing payment status and excludes them once fully delivered', function (): void {
    paidDoEnsurePostgresReady($this);
    $ctx = paidDoBootstrapWorkspace($this);

    paidDoLoginAs($this, $ctx['sales_email']);

    $soRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CREDIT',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'ordered_qty' => 3,
                'uom_name' => 'PACK',
                'unit_price' => 220000,
                'tax_rate' => 0.11,
            ]],
        ])
        ->assertCreated();

    $soId = (string) $soRes->json('data.id');
    $soLineId = (string) $soRes->json('data.lines.0.id');

    $submitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit")
        ->assertOk();
    $approvalId = (string) $submitRes->json('approval_item_id');

    paidDoLoginAs($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Confirm SO for dispatch test',
        ])
        ->assertOk();

    // Simulate upfront invoice + CN/settlement transitioning SO status to PARTIALLY_PAID before DO dispatch
    DB::connection('pgsql_super_admin')->table('sales_orders')
        ->where('id', $soId)
        ->update(['status' => 'PARTIALLY_PAID']);

    paidDoLoginAs($this, $ctx['warehouse_email']);

    // 1. PARTIALLY_PAID SO with undelivered lines appears in deliverable_only=true
    $deliverableList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders?branch_id={$ctx['branch_id']}&deliverable_only=true")
        ->assertOk();

    $listedIds = collect($deliverableList->json('data'))->pluck('id')->all();
    expect($listedIds)->toContain($soId);

    // 2. Partial dispatch (1 of 3) succeeds and preserves PARTIALLY_PAID status
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'PARTIAL_DELIVERY',
            'courier_name' => 'JNE Express',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 1]],
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'DISPATCHED');

    $soAfterPartial = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], fn ($c) => $c->table('sales_orders')
        ->where('id', $soId)->first());
    $soLineAfterPartial = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], fn ($c) => $c->table('sales_order_lines')
        ->where('id', $soLineId)->first());
    expect($soAfterPartial->status)->toBe('PARTIALLY_PAID');
    expect((float) $soLineAfterPartial->delivered_qty)->toBe(1.0);

    // Still appears in deliverable_only=true with 2 units remaining
    $deliverableAfterPartial = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders?branch_id={$ctx['branch_id']}&deliverable_only=true")
        ->assertOk();
    expect(collect($deliverableAfterPartial->json('data'))->pluck('id')->all())->toContain($soId);

    // 3. Remaining dispatch (2 of 3) succeeds, preserves PARTIALLY_PAID, and removes SO from deliverable_only=true
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'NORMAL',
            'courier_name' => 'JNE Express',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 2]],
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'DISPATCHED');

    $soAfterFull = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], fn ($c) => $c->table('sales_orders')
        ->where('id', $soId)->first());
    $soLineAfterFull = RlsAndSodTestHarness::runAsRole('pgsql_read', $ctx['tenant_id'], fn ($c) => $c->table('sales_order_lines')
        ->where('id', $soLineId)->first());
    expect($soAfterFull->status)->toBe('PARTIALLY_PAID');
    expect((float) $soLineAfterFull->delivered_qty)->toBe(3.0);

    $deliverableAfterFull = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders?branch_id={$ctx['branch_id']}&deliverable_only=true")
        ->assertOk();
    expect(collect($deliverableAfterFull->json('data'))->pluck('id')->all())->not->toContain($soId);

    // Subsequent dispatch returns 422 NO_DELIVERABLE_LINES
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'sales_order_id' => $soId,
            'resolution_mode' => 'NORMAL',
            'courier_name' => 'JNE Express',
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 1]],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'NO_DELIVERABLE_LINES');
});
