<?php

declare(strict_types=1);

use App\Mail\SubscriptionDunningMail;
use App\Models\User;
use App\Services\Auth\BuiltInRoles;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
    $this->flushHeaders();
});

function billingSeedTenant(
    string $slug,
    string $adminEmail,
    string $tier = 'TRIAL',
    string $status = 'TRIAL',
): array {
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $adminId = RlsAndSodTestHarness::uuid7();
    $staffId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => "PT {$slug}",
        'display_name' => $slug,
        'slug' => $slug,
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => $tier,
        'status' => $status,
        'trial_ends_at' => now()->addDays(10),
    ]);

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($tenantId, $buId, $branchId, $adminId, $staffId, $adminEmail, $slug): void {
        $conn->table('business_units')->insert([
            'id' => $buId,
            'tenant_id' => $tenantId,
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
            'status' => 'ACTIVE',
        ]);
        $conn->table('branches')->insert([
            'id' => $branchId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'code' => 'HQ',
            'name' => 'Headquarters',
            'status' => 'ACTIVE',
        ]);

        $roleMap = BuiltInRoles::seedForTenant($tenantId);

        $conn->table('users')->insert([
            [
                'id' => $adminId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Billing Admin',
                'email' => $adminEmail,
                'password_hash' => Hash::make('AdminPass#2026!'),
                'status' => 'ACTIVE',
            ],
            [
                'id' => $staffId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Billing Staff',
                'email' => "staff.{$slug}@japratest.co.id",
                'password_hash' => Hash::make('StaffPass#2026!'),
                'status' => 'ACTIVE',
            ],
        ]);

        $conn->table('role_user')->insert([
            ['tenant_id' => $tenantId, 'user_id' => $adminId, 'role_id' => $roleMap['TENANT_ADMIN']],
            ['tenant_id' => $tenantId, 'user_id' => $staffId, 'role_id' => $roleMap['SALES_STAFF']],
        ]);
    });

    $adminToken = User::on('pgsql_super_admin')->findOrFail($adminId)->createToken('ta-bill')->plainTextToken;
    $staffToken = User::on('pgsql_super_admin')->findOrFail($staffId)->createToken('staff-bill')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'bu_id' => $buId,
        'branch_id' => $branchId,
        'admin_id' => $adminId,
        'staff_id' => $staffId,
        'admin_headers' => ['Authorization' => "Bearer {$adminToken}"],
        'staff_headers' => ['Authorization' => "Bearer {$staffToken}"],
    ];
}

it('serves public plans, workspace usage metering, Xendit checkout, and automatic plan & entitlement activation via webhook (L2-PLAT-03, L2-WKS-02, L2-PUB-02)', function (): void {
    // Seed platform_modules catalog entries so entitlement sync creates rows cleanly
    DB::connection('pgsql_super_admin')->table('platform_modules')->insertOrIgnore([
        [
            'id' => RlsAndSodTestHarness::uuid7(),
            'code' => 'POS',
            'name' => 'Point of Sale',
            'category' => 'CORE_ADDON',
            'monthly_price' => 150000,
            'is_active' => true,
        ],
        [
            'id' => RlsAndSodTestHarness::uuid7(),
            'code' => 'SALES_CHANNELS',
            'name' => 'Sales Channels',
            'category' => 'CORE_ADDON',
            'monthly_price' => 250000,
            'is_active' => true,
        ],
    ]);

    // 1. Public plan catalog endpoint (/api/public/plans) for /pricing
    $this->getJson('https://app.japra.com/api/public/plans')
        ->assertOk()
        ->assertJsonPath('annual_discount_pct', 15)
        ->assertJsonPath('ppn_rate', 0.11);

    $tenantA = billingSeedTenant('bill-alpha', 'owner@bill-alpha.co.id', 'TRIAL', 'TRIAL');
    $tenantB = billingSeedTenant('bill-beta', 'owner@bill-beta.co.id', 'TRIAL', 'TRIAL');

    // Non-Tenant-Admin blocked 403
    $this->withHeaders($tenantA['staff_headers'])
        ->getJson('https://app.japra.com/api/workspace/billing')
        ->assertForbidden();

    // 2. Usage metering overview
    $this->withHeaders($tenantA['admin_headers'])
        ->getJson('https://app.japra.com/api/workspace/billing')
        ->assertOk()
        ->assertJsonPath('subscription.tier', 'TRIAL')
        ->assertJsonPath('usage.business_units.used', 1)
        ->assertJsonPath('usage.branches.used', 1)
        ->assertJsonPath('usage.users.used', 2)
        ->assertJsonPath('usage.pos_devices.used', 0)
        ->assertJsonPath('usage.storage.limit_mb', 500);

    // Enterprise checkout is blocked from self-serve (must contact sales)
    $this->withHeaders(array_merge($tenantA['admin_headers'], ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()]))
        ->postJson('https://app.japra.com/api/workspace/billing/checkout', [
            'plan_code' => 'ENTERPRISE',
            'billing_cycle' => 'MONTHLY',
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'CONTACT_SALES_REQUIRED');

    // 3. Initiate self-serve BUSINESS ANNUAL checkout (15% discount + 11% PPN)
    $checkout = $this->withHeaders(array_merge($tenantA['admin_headers'], ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()]))
        ->postJson('https://app.japra.com/api/workspace/billing/checkout', [
            'plan_code' => 'BUSINESS',
            'billing_cycle' => 'ANNUAL',
            'branch_count' => 2,
        ])
        ->assertCreated()
        ->assertJsonPath('status', 'checkout_created')
        ->assertJsonPath('invoice.plan_code', 'BUSINESS')
        ->assertJsonPath('invoice.billing_cycle', 'ANNUAL')
        ->assertJsonPath('invoice.branch_count', 2)
        ->assertJsonPath('invoice.status', 'ISSUED');

    // 649,000 * 2 * 12 * 0.85 = 13,239,600 subtotal; PPN 11% = 1,456,356; Total = 14,695,956
    expect((float) $checkout->json('invoice.subtotal_amount'))->toBe(13239600.0)
        ->and((float) $checkout->json('invoice.tax_ppn_amount'))->toBe(1456356.0)
        ->and((float) $checkout->json('invoice.total_amount'))->toBe(14695956.0)
        ->and((string) $checkout->json('checkout_url'))->toStartWith('https://checkout-staging.japra.test/invoices/');

    // RLS isolation: Tenant B cannot see Tenant A's subscription invoices
    $this->withHeaders($tenantB['admin_headers'])
        ->getJson('https://app.japra.com/api/workspace/billing/invoices')
        ->assertOk()
        ->assertJsonCount(0, 'invoices');

    // 4. Simulate Xendit PAID webhook callback -> auto-activates BUSINESS plan & entitlements
    $xenditExternalId = (string) $checkout->json('invoice.xendit_external_id');
    $xenditInvoiceId = (string) $checkout->json('invoice.xendit_invoice_id');

    $this->withHeaders([
        'X-CALLBACK-TOKEN' => 'test_xendit_callback_token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit', [
        'id' => 'evt-sub-paid-1',
        'event' => 'invoice.paid',
        'data' => [
            'id' => $xenditInvoiceId,
            'external_id' => $xenditExternalId,
            'status' => 'PAID',
            'payment_channel' => 'BCA_VA',
        ],
    ])->assertAccepted();

    $after = $this->withHeaders($tenantA['admin_headers'])
        ->getJson('https://app.japra.com/api/workspace/billing')
        ->assertOk();

    expect($after->json('subscription.tier'))->toBe('BUSINESS')
        ->and($after->json('subscription.status'))->toBe('ACTIVE')
        ->and($after->json('subscription.billing_cycle'))->toBe('ANNUAL')
        ->and($after->json('subscription.has_ever_paid'))->toBeTrue()
        ->and($after->json('invoices.0.status'))->toBe('PAID')
        ->and($after->json('invoices.0.payment_channel'))->toBe('BCA_VA');

    $enabledCodes = collect($after->json('module_entitlements'))
        ->where('is_enabled', true)
        ->pluck('module_code')
        ->all();
    expect($enabledCodes)->toContain('POS')
        ->and($enabledCodes)->toContain('SALES_CHANNELS');

    // 5. HARD_SUSPENDED recovery via /api/workspace/billing/checkout + webhook restores ACTIVE
    $suspended = billingSeedTenant('bill-hard', 'owner@bill-hard.co.id', 'BASIC', 'HARD_SUSPENDED');
    $recoveryCheckout = $this->withHeaders(array_merge($suspended['admin_headers'], ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()]))
        ->postJson('https://app.japra.com/api/workspace/billing/checkout', [
            'plan_code' => 'BASIC',
            'billing_cycle' => 'MONTHLY',
            'branch_count' => 1,
        ])
        ->assertCreated();

    $this->withHeaders([
        'X-CALLBACK-TOKEN' => 'test_xendit_callback_token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit', [
        'id' => 'evt-sub-recover-1',
        'event' => 'invoice.paid',
        'data' => [
            'id' => (string) $recoveryCheckout->json('invoice.xendit_invoice_id'),
            'external_id' => (string) $recoveryCheckout->json('invoice.xendit_external_id'),
            'status' => 'PAID',
        ],
    ])->assertAccepted();

    $recoveredRow = DB::connection('pgsql_super_admin')
        ->table('tenants')
        ->where('id', $suspended['tenant_id'])
        ->first();
    expect($recoveredRow->status)->toBe('ACTIVE')
        ->and($recoveredRow->has_ever_paid)->toBeTrue();
});

it('fixes trial_ends_at !== null classification bug for converted paid tenants and runs automated dunning in RunSubscriptionLifecycleCommand (L2-PLAT-03)', function (): void {
    Mail::fake();

    // Seed a converted paid tenant that STILL retains its historical trial_ends_at timestamp!
    $convertedTenant = billingSeedTenant('converted-paid', 'owner@converted.co.id', 'BUSINESS', 'SUSPENDED_READ_ONLY');
    DB::connection('pgsql_super_admin')
        ->table('tenants')
        ->where('id', $convertedTenant['tenant_id'])
        ->update([
            'trial_ends_at' => now()->subDays(90),
            'has_ever_paid' => true,
            'suspended_at' => now()->subDays(35), // >30d (trial threshold) but <60d (paid threshold)!
        ]);

    // Seed an ACTIVE paid tenant past current_period_end -> should enter GRACE_PERIOD & receive Dunning Level 1 email
    $overdueActiveTenant = billingSeedTenant('overdue-active', 'owner@overdue.co.id', 'BASIC', 'ACTIVE');
    DB::connection('pgsql_super_admin')
        ->table('tenants')
        ->where('id', $overdueActiveTenant['tenant_id'])
        ->update([
            'has_ever_paid' => true,
            'current_period_end' => now()->subDay(),
        ]);

    Artisan::call('japra:subscriptions:process-lifecycle');

    // Converted paid tenant MUST remain SUSPENDED_READ_ONLY at day 35 (60d paid threshold, NOT 30d trial threshold!)
    $convertedAfter = DB::connection('pgsql_super_admin')->table('tenants')->where('id', $convertedTenant['tenant_id'])->first();
    expect($convertedAfter->status)->toBe('SUSPENDED_READ_ONLY');

    // Now advance suspended_at to 65d -> becomes HARD_SUSPENDED WITH cold_storage_archive_ref (paid UU KUP 10y retention)
    DB::connection('pgsql_super_admin')
        ->table('tenants')
        ->where('id', $convertedTenant['tenant_id'])
        ->update(['suspended_at' => now()->subDays(65)]);

    Artisan::call('japra:subscriptions:process-lifecycle');

    $convertedHard = DB::connection('pgsql_super_admin')->table('tenants')->where('id', $convertedTenant['tenant_id'])->first();
    expect($convertedHard->status)->toBe('HARD_SUSPENDED')
        ->and((string) $convertedHard->cold_storage_archive_ref)->toStartWith('s3://japra-kup-cold-archive/');

    // Overdue ACTIVE tenant moved to GRACE_PERIOD & received SubscriptionDunningMail
    $overdueAfter = DB::connection('pgsql_super_admin')->table('tenants')->where('id', $overdueActiveTenant['tenant_id'])->first();
    expect($overdueAfter->status)->toBe('GRACE_PERIOD')
        ->and((int) $overdueAfter->dunning_level)->toBe(1);

    Mail::assertSent(SubscriptionDunningMail::class, fn (SubscriptionDunningMail $mail): bool => $mail->hasTo('owner@overdue.co.id') && $mail->dunningLevel === 1);
});
