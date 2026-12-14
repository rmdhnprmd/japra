<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\SalesQuotation;
use App\Models\User;
use App\Services\Sales\SalesDocumentListSupport;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route as RouteFacade;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function w23EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

/**
 * @return array{tenant_id: string, business_unit_id: string, branch_id: string, admin_email: string}
 */
function w23SetupTenant(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w23-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W23 Test {$run}",
            'full_name' => 'Admin W23',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w23-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W23 Test {$run}",
            'display_name' => "PT W23 Test {$run}",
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

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang_50% Jakarta',
            'code' => 'JKT_50%',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'SALES', 'FINANCE'],
            'active_roles' => ['BRANCH_MANAGER', 'SALES_STAFF', 'ACCOUNTANT', 'WAREHOUSE_STAFF'],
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

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'branch_id' => (string) $step3->json('branch.id'),
        'admin_email' => $adminEmail,
    ];
}

function w23CreateUser(string $tenantId, string $branchId, string $email, string $roleCode, string $fullName): User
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

function w23Login(mixed $test, string $email): void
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

test('likePattern escapes backslash, percent, and underscore wildcards (O-01)', function (): void {
    expect(SalesDocumentListSupport::likePattern('  100%_test\\ok  '))
        ->toBe('%100\\%\\_test\\\\ok%');
});

test('customer restore route attaches idempotent middleware and replays duplicate POST (S-01)', function (): void {
    /** @var Route|null $restoreRoute */
    $restoreRoute = collect(RouteFacade::getRoutes()->getRoutes())
        ->first(static fn (Route $r): bool => $r->uri() === 'api/sales/customers/{customerId}/restore' && in_array('POST', $r->methods(), true));

    expect($restoreRoute)->not->toBeNull();
    expect($restoreRoute?->gatherMiddleware())->toContain('idempotent');

    w23EnsurePostgresReady($this);
    $ctx = w23SetupTenant($this);
    $bmEmail = 'bm-w23-restore@japra-test.id';
    w23CreateUser($ctx['tenant_id'], $ctx['branch_id'], $bmEmail, 'BRANCH_MANAGER', 'Branch Manager W23');
    w23Login($this, $bmEmail);

    $createRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v4()->toRfc4122()])
        ->postJson('https://app.japra.com/api/sales/customers', [
            'branch_id' => $ctx['branch_id'],
            'code' => 'CUST-IDEM-01',
            'name' => 'PT Idempotent Restore',
            'pic_name' => 'Sari',
            'contact_email' => 'sari@idem.test',
            'phone_number' => '081234567890',
            'payment_terms_days' => 30,
            'credit_limit' => 5000000,
        ]);
    $createRes->assertCreated();
    $customerId = (string) $createRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/sales/customers/{$customerId}?branch_id={$ctx['branch_id']}")
        ->assertOk();

    $idemKey = Uuid::v4()->toRfc4122();
    $first = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $idemKey])
        ->postJson("https://app.japra.com/api/sales/customers/{$customerId}/restore?branch_id={$ctx['branch_id']}");
    $first->assertOk()->assertJsonPath('status', 'restored');
    expect($first->headers->get('X-Idempotency-Replay'))->toBeNull();

    // Without idempotency replay, restoring an already-active customer fails with 404.
    $second = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => $idemKey])
        ->postJson("https://app.japra.com/api/sales/customers/{$customerId}/restore?branch_id={$ctx['branch_id']}");
    $second->assertOk()
        ->assertHeader('X-Idempotency-Replay', 'true')
        ->assertJsonPath('status', 'restored')
        ->assertJsonPath('data.id', $customerId);
});

test('ar-reference-context blocks SALES_STAFF with 403 while permitting ACCOUNTANT (S-03)', function (): void {
    w23EnsurePostgresReady($this);
    $ctx = w23SetupTenant($this);

    $accEmail = 'acc-w23@japra-test.id';
    $salesEmail = 'sls-w23@japra-test.id';
    $acc = w23CreateUser($ctx['tenant_id'], $ctx['branch_id'], $accEmail, 'ACCOUNTANT', 'Accountant W23');
    w23CreateUser($ctx['tenant_id'], $ctx['branch_id'], $salesEmail, 'SALES_STAFF', 'Sales W23');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $custA = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'code' => 'CUST-A',
        'name' => 'PT Customer A',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
        'is_sample_data' => false,
    ]);
    $custB = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'code' => 'CUST-B',
        'name' => 'PT Customer B Confidential',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
        'is_sample_data' => false,
    ]);

    $invA = SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $custA->id,
        'invoice_number' => 'INV-W23-0001',
        'status' => 'ISSUED',
        'total_amount' => '100000.0000',
        'paid_amount' => '0.0000',
        'credited_amount' => '0.0000',
        'due_date' => '2026-12-31',
        'created_by' => $acc->id,
        'is_sample_data' => false,
    ]);

    SalesInvoice::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $custB->id,
        'invoice_number' => 'INV-W23-0002',
        'status' => 'PAID',
        'total_amount' => '250000.0000',
        'paid_amount' => '250000.0000',
        'credited_amount' => '0.0000',
        'due_date' => '2026-12-20',
        'ar_payment_reference' => 'TRF-SECRET-99',
        'ar_verified_at' => now(),
        'created_by' => $acc->id,
        'is_sample_data' => false,
    ]);

    w23Login($this, $salesEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invA->id}/ar-reference-context?reference=TRF-SECRET-99&include_recent=1")
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    w23Login($this, $accEmail);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invA->id}/ar-reference-context?reference=TRF-SECRET-99&include_recent=1")
        ->assertOk()
        ->assertJsonPath('data.reference_matches.0.invoice_number', 'INV-W23-0002');
});

test('Customer search and SalesDocumentListSupport escape % and _ SQL wildcards literally (O-01)', function (): void {
    w23EnsurePostgresReady($this);
    $ctx = w23SetupTenant($this);

    $salesA = w23CreateUser($ctx['tenant_id'], $ctx['branch_id'], 'sls-a@japra-test.id', 'SALES_STAFF', 'Budi_50% Literal');
    $salesB = w23CreateUser($ctx['tenant_id'], $ctx['branch_id'], 'sls-b@japra-test.id', 'SALES_STAFF', 'Budi 500 Regular');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $custLiteral = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'code' => 'CUST-PCT',
        'name' => 'PT Margin 50%_Literal',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
        'is_sample_data' => false,
    ]);

    $custWild = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'code' => 'CUST-PLAIN',
        'name' => 'PT Plain Name',
        'payment_terms_days' => 30,
        'credit_limit' => '10000000.0000',
        'is_sample_data' => false,
    ]);

    $branchRegular = Branch::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['business_unit_id'],
        'code' => 'BDG-01',
        'name' => 'Cabang Bandung Regular',
        'timezone' => 'Asia/Jakarta',
        'is_active' => true,
    ]);

    $prodLiteral = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['business_unit_id'],
        'sku' => 'SKU_50%',
        'name' => 'Product Literal 50%',
        'base_uom' => 'PCS',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    // Test GET /api/sales/customers?q=% and ?q=_
    $percentRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers?q='.urlencode('%'));
    $percentRes->assertOk();
    expect(collect($percentRes->json('data'))->pluck('id')->all())->toBe([$custLiteral->id]);

    $underscoreRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/customers?q='.urlencode('_'));
    $underscoreRes->assertOk();
    expect(collect($underscoreRes->json('data'))->pluck('id')->all())->toBe([$custLiteral->id]);

    // Test User::scopeMatchingName and SalesDocumentListSupport::orCommonRelationSearch literal matching
    expect(User::query()->where('tenant_id', $ctx['tenant_id'])->matchingName('%')->pluck('id')->all())
        ->toBe([$salesA->id]);
    expect(User::query()->where('tenant_id', $ctx['tenant_id'])->matchingName('_')->pluck('id')->all())
        ->toBe([$salesA->id]);

    $sqLiteral = SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'customer_id' => $custLiteral->id,
        'quotation_number' => 'QUO-LIT-01',
        'status' => 'DRAFT',
        'valid_until' => '2026-12-31',
        'subtotal' => '100000.0000',
        'discount_amount' => '0.0000',
        'tax_amount' => '0.0000',
        'total_amount' => '100000.0000',
        'created_by' => $salesA->id,
        'is_sample_data' => false,
    ]);
    $sqLiteral->lines()->create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'product_id' => $prodLiteral->id,
        'description' => 'Item',
        'qty' => '1.0000',
        'unit_price' => '100000.0000',
        'tax_rate' => '0.00',
        'line_total' => '100000.0000',
    ]);

    SalesQuotation::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $branchRegular->id,
        'customer_id' => $custWild->id,
        'quotation_number' => 'QUO-REG-02',
        'status' => 'DRAFT',
        'valid_until' => '2026-12-31',
        'subtotal' => '100000.0000',
        'discount_amount' => '0.0000',
        'tax_amount' => '0.0000',
        'total_amount' => '100000.0000',
        'created_by' => $salesB->id,
        'is_sample_data' => false,
    ]);

    $listSupport = app(SalesDocumentListSupport::class);
    $matchedIds = SalesQuotation::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where(static fn ($sub) => $listSupport->orCommonRelationSearch($sub, '50%'))
        ->pluck('id')
        ->all();

    expect($matchedIds)->toBe([$sqLiteral->id]);
});
