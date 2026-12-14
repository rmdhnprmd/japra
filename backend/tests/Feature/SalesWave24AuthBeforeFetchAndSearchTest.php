<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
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

function w24EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

/**
 * @return array{tenant_id: string, business_unit_id: string, branch_jkt_id: string, branch_bdg_id: string, admin_email: string}
 */
function w24SetupTenant(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w24-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W24 Test {$run}",
            'full_name' => 'Admin W24',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w24-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W24 Test {$run}",
            'display_name' => "PT W24 Test {$run}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertOk();
    $buId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE', 'HR'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'HR_PAYROLL'],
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
    $bdgBranch = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'BDG-01',
        'name' => 'Cabang Bandung',
        'timezone' => 'Asia/Jakarta',
        'status' => 'ACTIVE',
        'is_head_office' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'branch_jkt_id' => (string) $step3->json('branch.id'),
        'branch_bdg_id' => $bdgBranch->id,
        'admin_email' => $adminEmail,
    ];
}

function w24CreateUser(string $tenantId, string $branchId, string $email, string $roleCode, string $fullName): User
{
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $role = Role::query()->where('tenant_id', $tenantId)->where('code', $roleCode)->firstOrFail();

    $user = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => $fullName,
        'email' => $email,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);

    $user->roles()->attach($role->id, ['tenant_id' => $tenantId]);

    return $user;
}

function w24Login(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout', []);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();
}

test('single-doc Customer, SQ, SO, and CN endpoints authorize before fetching by UUID (S-02 part 1)', function (): void {
    w24EnsurePostgresReady($this);
    $ctx = w24SetupTenant($this);

    $hrUser = w24CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'hr-w24@japra-test.id', 'HR_PAYROLL', 'HR User');
    $slsUser = w24CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'sls-w24@japra-test.id', 'SALES_STAFF', 'Sales User');
    w24CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'bm-jkt-w24@japra-test.id', 'BRANCH_MANAGER', 'BM Jakarta');
    w24CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'acc-jkt-w24@japra-test.id', 'ACCOUNTANT', 'Acc Jakarta');
    w24CreateUser($ctx['tenant_id'], $ctx['branch_bdg_id'], 'bm-bdg-w24@japra-test.id', 'BRANCH_MANAGER', 'BM Bandung');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-W24-01',
        'name' => 'PT W24 Customer',
        'payment_terms_days' => 30,
        'status' => 'ACTIVE',
        'created_by' => $slsUser->id,
    ]);

    $sqJkt = SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'quotation_number' => 'QUO-W24-0001',
        'status' => 'DRAFT',
        'valid_until' => '2026-12-31',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'grand_total' => 100000,
        'created_by' => $slsUser->id,
    ]);

    $soJkt = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'so_number' => 'SO-W24-0001',
        'payment_terms_type' => 'CASH',
        'status' => 'DRAFT',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'total_amount' => 100000,
        'created_by' => $slsUser->id,
    ]);

    $invJkt = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_order_id' => $soJkt->id,
        'customer_id' => $customer->id,
        'invoice_number' => 'INV-W24-0001',
        'invoice_date' => '2026-12-08',
        'due_date' => '2026-12-08',
        'status' => 'ISSUED',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'total_amount' => 100000,
        'paid_amount' => 0,
        'credited_amount' => 0,
        'created_by' => $hrUser->id,
    ]);

    $cnJkt = CreditNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_invoice_id' => $invJkt->id,
        'cn_number' => 'CN-W24-0001',
        'reason' => 'W24 test CN',
        'status' => 'DRAFT',
        'subtotal' => 50000,
        'tax_total' => 0,
        'total_amount' => 50000,
        'created_by' => $slsUser->id,
    ]);

    $nonExistentUuid = Uuid::v7()->toRfc4122();

    // 1. STRICT Tenant Admin (already authenticated from setup) gets 403 STRICT_TA_CREATE_BLOCKED pre-fetch
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$nonExistentUuid}", ['name' => 'TA Blocked'])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/orders/{$nonExistentUuid}/submit", [])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}/submit", [])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    // View-only TA can still GET any branch document across tenant without passing branch_id
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soJkt->id}")
        ->assertOk()
        ->assertJsonPath('data.id', $soJkt->id);

    // 2. Unauthorized role (HR) receives uniform 403 INSUFFICIENT_PERMISSION on non-existent UUIDs (never 404 oracle)
    w24Login($this, 'hr-w24@japra-test.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$nonExistentUuid}", ['name' => 'Blocked'])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/quotations/{$nonExistentUuid}")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/quotations/{$nonExistentUuid}/pdf")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/quotations/{$nonExistentUuid}", ['notes' => 'Blocked'])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/quotations/{$nonExistentUuid}/convert", [])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$nonExistentUuid}")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$nonExistentUuid}/pdf")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/orders/{$nonExistentUuid}", ['notes' => 'Blocked'])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/orders/{$nonExistentUuid}/cancel", [])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}/pdf")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}", [
            'reason' => 'Blocked',
            'lines' => [[
                'return_condition' => 'PRICE_ADJUSTMENT',
                'qty' => 1,
                'unit_price' => 1000,
            ]],
        ])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}/post", [])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    // 3. SALES_STAFF on post-reversal and BM on branch with active Accountant get 403 pre-fetch on non-existent CN
    w24Login($this, 'sls-w24@japra-test.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}/post", [])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    w24Login($this, 'bm-jkt-w24@japra-test.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$nonExistentUuid}/post", [])
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    // 4. Cross-branch BM isolation + CustomerController::update branch_id parity
    w24Login($this, 'bm-bdg-w24@japra-test.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/quotations/{$sqJkt->id}")
        ->assertNotFound()
        ->assertJsonPath('error', 'QUOTATION_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soJkt->id}")
        ->assertNotFound()
        ->assertJsonPath('error', 'SO_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/credit-notes/{$cnJkt->id}")
        ->assertNotFound()
        ->assertJsonPath('error', 'CN_NOT_FOUND');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soJkt->id}?branch_id={$ctx['branch_jkt_id']}")
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customer->id}", [
            'branch_id' => $ctx['branch_jkt_id'],
            'name' => 'Cross Branch Fail',
        ])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/sales/customers/{$customer->id}", [
            'branch_id' => $ctx['branch_bdg_id'],
            'name' => 'Updated Via Own Branch',
        ])
        ->assertOk()
        ->assertJsonPath('data.name', 'Updated Via Own Branch');
});

test('SQ, SO, and CN index search escapes SQL LIKE % and _ wildcards literally (O-01 part 2)', function (): void {
    w24EnsurePostgresReady($this);
    $ctx = w24SetupTenant($this);
    $slsUser = w24CreateUser($ctx['tenant_id'], $ctx['branch_jkt_id'], 'sls-w24-like@japra-test.id', 'SALES_STAFF', 'Sales LIKE');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-LIKE-W24',
        'name' => 'PT Normal Buyer',
        'payment_terms_days' => 30,
        'status' => 'ACTIVE',
        'created_by' => $slsUser->id,
    ]);

    $sqMatch = SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'quotation_number' => 'QUO-W24-LIKE-1',
        'status' => 'DRAFT',
        'valid_until' => '2026-12-31',
        'notes' => 'Diskon 50%_spesial',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'grand_total' => 100000,
        'created_by' => $slsUser->id,
    ]);

    SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'quotation_number' => 'QUO-W24-LIKE-2',
        'status' => 'DRAFT',
        'valid_until' => '2026-12-31',
        'notes' => 'Diskon 500x normal',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'grand_total' => 100000,
        'created_by' => $slsUser->id,
    ]);

    $soMatch = SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'so_number' => 'SO-W24-LIKE-1',
        'payment_terms_type' => 'CASH',
        'status' => 'DRAFT',
        'notes' => 'Promo 50%_vip',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'total_amount' => 100000,
        'created_by' => $slsUser->id,
    ]);

    SalesOrder::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'customer_id' => $customer->id,
        'so_number' => 'SO-W24-LIKE-2',
        'payment_terms_type' => 'CASH',
        'status' => 'DRAFT',
        'notes' => 'Promo 500x biasa',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'total_amount' => 100000,
        'created_by' => $slsUser->id,
    ]);

    $inv = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_order_id' => $soMatch->id,
        'customer_id' => $customer->id,
        'invoice_number' => 'INV-W24-LIKE-1',
        'invoice_date' => '2026-12-08',
        'due_date' => '2026-12-08',
        'status' => 'ISSUED',
        'subtotal' => 100000,
        'discount_total' => 0,
        'tax_total' => 0,
        'total_amount' => 100000,
        'paid_amount' => 0,
        'credited_amount' => 0,
        'created_by' => $slsUser->id,
    ]);

    $cnMatch = CreditNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_invoice_id' => $inv->id,
        'cn_number' => 'CN-W24-LIKE-1',
        'reason' => 'Rebate 50%_tier',
        'status' => 'DRAFT',
        'subtotal' => 10000,
        'tax_total' => 0,
        'total_amount' => 10000,
        'created_by' => $slsUser->id,
    ]);

    CreditNote::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_jkt_id'],
        'sales_invoice_id' => $inv->id,
        'cn_number' => 'CN-W24-LIKE-2',
        'reason' => 'Rebate 500x biasa',
        'status' => 'DRAFT',
        'subtotal' => 10000,
        'tax_total' => 0,
        'total_amount' => 10000,
        'created_by' => $slsUser->id,
    ]);

    w24Login($this, 'sls-w24-like@japra-test.id');

    $sqRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/quotations?q=50%25_');
    $sqRes->assertOk();
    expect(collect($sqRes->json('data'))->pluck('id')->all())->toBe([$sqMatch->id]);

    $soRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/orders?q=50%25_');
    $soRes->assertOk();
    expect(collect($soRes->json('data'))->pluck('id')->all())->toBe([$soMatch->id]);

    $cnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/credit-notes?q=50%25_');
    $cnRes->assertOk();
    expect(collect($cnRes->json('data'))->pluck('id')->all())->toBe([$cnMatch->id]);
});
