<?php

declare(strict_types=1);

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

function seedTenantForCrm(string $slug, string $email, string $tier = 'BUSINESS', string $status = 'ACTIVE'): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();
    $customerId = RlsAndSodTestHarness::uuid7();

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
        'name' => 'Retail BU',
        'unit_type' => 'RETAIL',
    ]);

    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'RET1',
        'name' => 'Flagship Jakarta',
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $userId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'CRM Lead',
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

    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $tenantId,
        'code' => 'CUST-001',
        'name' => 'Siti Rahmawati',
        'phone_number' => '081234567890',
    ]);

    $user = \App\Models\User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('crm-test')->plainTextToken;

    return compact('tenantId', 'buId', 'branchId', 'userId', 'customerId', 'token');
}

it('blocks BASIC plan without CRM entitlement and unlocks when entitled', function (): void {
    $ctx = seedTenantForCrm('basic-crm', 'basic-crm@example.test', 'BASIC', 'ACTIVE');

    $this->withToken($ctx['token'])
        ->getJson('/api/crm/overview')
        ->assertForbidden()
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN')
        ->assertJsonPath('module', 'CRM');

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $ctx['tenantId'],
        'module_code' => 'CRM',
        'is_enabled' => true,
    ]);

    $this->withToken($ctx['token'])
        ->getJson('/api/crm/overview')
        ->assertOk()
        ->assertJsonPath('overview.enrolled_members', 0);
});

it('handles loyalty tiers, earn/redeem points, auto-tier upgrade, and PSAK 72 journal posting', function (): void {
    $ctx = seedTenantForCrm('biz-crm', 'biz-crm@example.test', 'BUSINESS', 'ACTIVE');

    // 1. Create Silver and Gold tiers
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/tiers', [
            'code' => 'SILVER',
            'name' => 'Silver Member',
            'min_lifetime_spend' => 0,
            'min_points' => 0,
            'earn_rate_per_10k' => 1,
            'point_value_idr' => 100,
            'discount_pct' => 2,
            'sort_order' => 1,
        ])
        ->assertCreated();

    $goldRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/tiers', [
            'code' => 'GOLD',
            'name' => 'Gold VIP',
            'min_lifetime_spend' => 1000000,
            'min_points' => 100,
            'earn_rate_per_10k' => 2,
            'point_value_idr' => 150,
            'discount_pct' => 5,
            'sort_order' => 2,
        ])
        ->assertCreated();
    $goldId = (string) $goldRes->json('tier.id');

    // 2. Earn points from a Rp 1,500,000 purchase -> 150 pts @ Rp 100 = Rp 15,000 deferred liability + auto-upgrade to GOLD
    $earnRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/loyalty/mutate', [
            'customer_id' => $ctx['customerId'],
            'branch_id' => $ctx['branchId'],
            'entry_type' => 'EARN',
            'order_amount' => 1500000,
            'source_type' => 'POS_ORDER',
            'notes' => 'POS checkout purchase',
        ])
        ->assertCreated()
        ->assertJsonPath('account.points_balance', 150)
        ->assertJsonPath('account.tier_id', $goldId)
        ->assertJsonPath('account.tier_code', 'GOLD');

    $earnJournalId = (string) $earnRes->json('ledger_entry.journal_entry_id');
    expect($earnJournalId)->not->toBeEmpty();

    $earnLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $earnJournalId)
        ->get(['c.code', 'l.debit', 'l.credit']);

    expect((float) $earnLines->firstWhere('code', '4103')->debit)->toBe(15000.0);
    expect((float) $earnLines->firstWhere('code', '2118')->credit)->toBe(15000.0);

    // 3. Redeem 50 points (now in GOLD tier @ Rp 150/pt = Rp 7,500 liability released -> revenue)
    $redeemRes = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/loyalty/mutate', [
            'customer_id' => $ctx['customerId'],
            'branch_id' => $ctx['branchId'],
            'entry_type' => 'REDEEM',
            'points' => 50,
            'source_type' => 'POS_ORDER',
            'notes' => 'POS points redemption',
        ])
        ->assertCreated()
        ->assertJsonPath('account.points_balance', 100)
        ->assertJsonPath('ledger_entry.monetary_value', 7500);

    $redeemJournalId = (string) $redeemRes->json('ledger_entry.journal_entry_id');
    $redeemLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $redeemJournalId)
        ->get(['c.code', 'l.debit', 'l.credit']);

    expect((float) $redeemLines->firstWhere('code', '2118')->debit)->toBe(7500.0);
    expect((float) $redeemLines->firstWhere('code', '4101')->credit)->toBe(7500.0);

    // 4. Attempting to redeem more than remaining 100 points fails cleanly
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/loyalty/mutate', [
            'customer_id' => $ctx['customerId'],
            'entry_type' => 'REDEEM',
            'points' => 500,
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'INSUFFICIENT_LOYALTY_POINTS');
});

it('validates and redeems vouchers with limits and logs customer retention activities', function (): void {
    $ctx = seedTenantForCrm('voucher-crm', 'voucher-crm@example.test', 'BUSINESS', 'ACTIVE');

    // Create 15% voucher capped at Rp 50,000, min order Rp 200,000, 1 use per customer
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/vouchers', [
            'code' => 'VIP15',
            'name' => 'VIP 15% Off (Max 50k)',
            'discount_type' => 'PERCENTAGE',
            'discount_value' => 15,
            'min_order_amount' => 200000,
            'max_discount_amount' => 50000,
            'usage_limit_total' => 10,
            'usage_limit_per_customer' => 1,
        ])
        ->assertCreated();

    // Below min order -> 422
    $this->withToken($ctx['token'])
        ->postJson('/api/crm/vouchers/validate', [
            'code' => 'VIP15',
            'order_amount' => 100000,
            'customer_id' => $ctx['customerId'],
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'MIN_ORDER_NOT_MET');

    // Valid order Rp 500,000 -> 15% = 75,000 capped at 50,000
    $this->withToken($ctx['token'])
        ->postJson('/api/crm/vouchers/validate', [
            'code' => 'VIP15',
            'order_amount' => 500000,
            'customer_id' => $ctx['customerId'],
        ])
        ->assertOk()
        ->assertJsonPath('validation.discount_amount', 50000)
        ->assertJsonPath('validation.net_amount', 450000);

    // Redeem once succeeds
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/vouchers/redeem', [
            'code' => 'VIP15',
            'order_amount' => 500000,
            'customer_id' => $ctx['customerId'],
            'branch_id' => $ctx['branchId'],
            'source_type' => 'POS_ORDER',
        ])
        ->assertCreated()
        ->assertJsonPath('redemption.discount_applied', 50000);

    // Second redemption for same customer fails per-customer limit
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/vouchers/redeem', [
            'code' => 'VIP15',
            'order_amount' => 500000,
            'customer_id' => $ctx['customerId'],
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'CUSTOMER_VOUCHER_LIMIT_REACHED');

    // Log retention activity with upcoming follow-up
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/activities', [
            'customer_id' => $ctx['customerId'],
            'branch_id' => $ctx['branchId'],
            'activity_type' => 'WHATSAPP',
            'subject' => 'Post-purchase retention check-in',
            'notes' => 'Customer satisfied with product quality.',
            'outcome' => 'POSITIVE',
            'next_follow_up_at' => now()->addDays(7)->toIso8601String(),
        ])
        ->assertCreated()
        ->assertJsonPath('activity.activity_type', 'WHATSAPP');

    $this->withToken($ctx['token'])
        ->getJson('/api/crm/overview')
        ->assertOk()
        ->assertJsonPath('overview.active_vouchers', 1)
        ->assertJsonPath('overview.total_voucher_redemptions', 1)
        ->assertJsonPath('overview.upcoming_follow_ups', 1);
});

it('enforces FORCE RLS isolation on CRM & Loyalty tables across tenants', function (): void {
    $tenantA = seedTenantForCrm('crm-alpha', 'crm-a@example.test', 'BUSINESS', 'ACTIVE');
    $tenantB = seedTenantForCrm('crm-beta', 'crm-b@example.test', 'BUSINESS', 'ACTIVE');

    $this->withToken($tenantA['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/tiers', [
            'code' => 'ALPHA-VIP',
            'name' => 'Alpha VIP',
        ])
        ->assertCreated();

    $this->withToken($tenantA['token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/vouchers', [
            'code' => 'ALPHA50',
            'name' => 'Alpha 50k',
            'discount_type' => 'FIXED_AMOUNT',
            'discount_value' => 50000,
        ])
        ->assertCreated();

    $this->withToken($tenantB['token'])
        ->getJson('/api/crm/tiers')
        ->assertOk()
        ->assertJsonCount(0, 'tiers');

    $this->withToken($tenantB['token'])
        ->getJson('/api/crm/vouchers')
        ->assertOk()
        ->assertJsonCount(0, 'vouchers');
});
