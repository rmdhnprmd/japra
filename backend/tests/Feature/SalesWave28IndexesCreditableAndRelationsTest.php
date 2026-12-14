<?php

declare(strict_types=1);

use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function w28EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function w28LoginAs(mixed $test, string $email): void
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
 * @return array{tenant_id: string, business_unit_id: string, branch_id: string, accountant_email: string, sales_email: string, bm_email: string, customer_id: string, product_id: string}
 */
function w28BootstrapWorkspace(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w28-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W28 Test {$run}",
            'full_name' => 'Admin W28',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w28-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W28 Test {$run}",
            'display_name' => "PT W28 Test {$run}",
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

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $accRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'ACCOUNTANT')->firstOrFail();
    $salesRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'SALES_STAFF')->firstOrFail();
    $bmRole = Role::query()->where('tenant_id', $tenantId)->where('code', 'BRANCH_MANAGER')->firstOrFail();

    $accEmail = "acc-w28-{$run}@japra-test.id";
    $accUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Accountant W28',
        'email' => $accEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $accUser->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $salesEmail = "sales-w28-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales W28',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $bmEmail = "bm-w28-{$run}@japra-test.id";
    $bmUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Branch Manager W28',
        'email' => $bmEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $bmUser->roles()->attach($bmRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-W28-01',
        'name' => 'PT Customer W28',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@w28.test',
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
        'sku' => 'SKU-W28-01',
        'name' => 'Kopra Premium W28',
        'category' => 'GOODS',
        'base_uom' => 'PCS',
        'cost_price' => '100000.0000',
        'sell_price' => '220000.0000',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'branch_id' => $branchId,
        'accountant_email' => $accEmail,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
    ];
}

test('W2.8 composite and functional sales indexes exist in PostgreSQL', function (): void {
    w28EnsurePostgresReady($this);

    $rows = DB::connection('pgsql_super_admin')->select(<<<'SQL'
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN (
              'idx_sales_quotations_branch_status',
              'idx_sales_quotations_tenant_customer_created',
              'idx_sales_orders_tenant_customer_created',
              'idx_sales_invoices_tenant_customer_created',
              'idx_sales_invoices_tenant_so',
              'idx_credit_notes_tenant_invoice',
              'idx_sales_invoices_branch_ar_ref_norm'
          )
    SQL);

    $byName = collect($rows)->keyBy('indexname');

    expect($byName)->toHaveCount(7)
        ->and((string) $byName['idx_sales_quotations_branch_status']->indexdef)->toContain('(tenant_id, branch_id, status, created_at DESC)')
        ->and((string) $byName['idx_sales_quotations_tenant_customer_created']->indexdef)->toContain('(tenant_id, customer_id, created_at DESC)')
        ->and((string) $byName['idx_sales_orders_tenant_customer_created']->indexdef)->toContain('(tenant_id, customer_id, created_at DESC)')
        ->and((string) $byName['idx_sales_invoices_tenant_customer_created']->indexdef)->toContain('(tenant_id, customer_id, created_at DESC)')
        ->and((string) $byName['idx_sales_invoices_tenant_so']->indexdef)->toContain('(tenant_id, sales_order_id)')
        ->and((string) $byName['idx_credit_notes_tenant_invoice']->indexdef)->toContain('(tenant_id, sales_invoice_id)')
        ->and(strtolower((string) $byName['idx_sales_invoices_branch_ar_ref_norm']->indexdef))->toContain('lower(btrim((ar_payment_reference)::text))');
});

test('W2.8 creditable_balance subtracts active unposted CNs without N+1, formats 422 in IDR, bounds CN customer projection, and sanitizes PDF filenames', function (): void {
    w28EnsurePostgresReady($this);
    $ctx = w28BootstrapWorkspace($this);

    w28LoginAs($this, $ctx['accountant_email']);

    // Invoice 1: 3 x 220.000 + 11% PPN = 732.600
    $conn = DB::connection();
    $conn->flushQueryLog();
    $conn->enableQueryLog();

    $inv1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [
                [
                    'product_id' => $ctx['product_id'],
                    'description' => 'Item W28 1',
                    'qty' => 3,
                    'unit_price' => 220000,
                    'tax_rate' => 0.11,
                ],
            ],
        ])
        ->assertCreated();

    $storeQueries = $conn->getQueryLog();
    $conn->disableQueryLog();

    $inv1SelectCount = collect($storeQueries)
        ->filter(fn (array $q): bool => str_starts_with(strtolower(ltrim((string) $q['query'])), 'select') && str_contains(strtolower((string) $q['query']), 'from "sales_invoices"'))
        ->count();
    // Idempotency lookup is skipped when header absent; no redundant controller ->load() re-query on sales_invoices.
    expect($inv1SelectCount)->toBeLessThanOrEqual(2);

    $inv1Id = (string) $inv1Res->json('data.id');
    expect((float) $inv1Res->json('data.remaining_balance'))->toBe(732600.0)
        ->and((float) $inv1Res->json('data.creditable_balance'))->toBe(732600.0);

    // Invoice 2 for multi-row index N+1 check
    $inv2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'due_date' => '2026-12-30',
            'lines' => [
                [
                    'product_id' => $ctx['product_id'],
                    'description' => 'Item W28 2',
                    'qty' => 1,
                    'unit_price' => 100000,
                    'tax_rate' => 0.11,
                ],
            ],
        ])
        ->assertCreated();
    $inv2Id = (string) $inv2Res->json('data.id');

    // Switch to Sales to create & submit CN-1 for Rp 222.000 (PENDING_APPROVAL)
    w28LoginAs($this, $ctx['sales_email']);

    $cn1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctx['branch_id'],
            'sales_invoice_id' => $inv1Id,
            'reason' => 'Damaged pack',
            'lines' => [
                [
                    'product_id' => $ctx['product_id'],
                    'qty' => 1,
                    'unit_price' => 200000,
                    'tax_rate' => 0.11,
                    'return_condition' => 'PRICE_ADJUSTMENT',
                ],
            ],
        ])
        ->assertCreated();

    $cn1Id = (string) $cn1Res->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/credit-notes/{$cn1Id}/submit")
        ->assertOk()
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');

    // 422 creating CN exceeding remaining creditable balance (732.600 - 222.000 = 510.600) must format IDR
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'branch_id' => $ctx['branch_id'],
            'sales_invoice_id' => $inv1Id,
            'reason' => 'Over limit test',
            'lines' => [
                [
                    'product_id' => $ctx['product_id'],
                    'qty' => 1,
                    'unit_price' => 700000,
                    'tax_rate' => 0.11,
                    'return_condition' => 'PRICE_ADJUSTMENT',
                ],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE')
        ->assertJsonPath('message', 'Credit Note total (Rp 777.000) exceeds remaining creditable invoice balance (Rp 510.600).');

    // Invoice index & show reflect creditable_balance = 510.600 while remaining_balance = 732.600, without N+1
    w28LoginAs($this, $ctx['accountant_email']);

    $conn->flushQueryLog();
    $conn->enableQueryLog();
    $indexRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/invoices')
        ->assertOk();
    $indexQueries = $conn->getQueryLog();
    $conn->disableQueryLog();

    $cnBatchQueries = collect($indexQueries)
        ->filter(fn (array $q): bool => str_contains(strtolower((string) $q['query']), 'from "credit_notes"'))
        ->count();
    expect($cnBatchQueries)->toBe(1);

    $inv1Row = collect($indexRes->json('data'))->firstWhere('id', $inv1Id);
    $inv2Row = collect($indexRes->json('data'))->firstWhere('id', $inv2Id);
    expect($inv1Row)->not->toBeNull()
        ->and((float) $inv1Row['remaining_balance'])->toBe(732600.0)
        ->and((float) $inv1Row['creditable_balance'])->toBe(510600.0)
        ->and((float) $inv2Row['creditable_balance'])->toBe(111000.0);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv1Id}")
        ->assertOk()
        ->assertJsonPath('data.remaining_balance', 732600)
        ->assertJsonPath('data.creditable_balance', 510600);

    // Cancel CN-1 restores creditable_balance to 732.600? Wait: CN-1 is PENDING_APPROVAL so test POSTED + cancelled behavior cleanly:
    DB::connection('pgsql_super_admin')->table('credit_notes')
        ->where('id', $cn1Id)
        ->update(['status' => 'POSTED']);
    DB::connection('pgsql_super_admin')->table('sales_invoices')
        ->where('id', $inv1Id)
        ->update(['credited_amount' => '222000.0000']);

    // POSTED CN is already reflected in credited_amount, so creditable_balance stays 510.600 (no double count)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$inv1Id}")
        ->assertOk()
        ->assertJsonPath('data.remaining_balance', 510600)
        ->assertJsonPath('data.creditable_balance', 510600);

    // Credit Note list uses bounded customers projection (no credit_limit / notes column) & returns expected contact fields
    $conn->flushQueryLog();
    $conn->enableQueryLog();
    $cnListRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/credit-notes')
        ->assertOk();
    $cnListQueries = $conn->getQueryLog();
    $conn->disableQueryLog();

    $customerQuery = collect($cnListQueries)
        ->map(static fn (array $q): string => (string) $q['query'])
        ->first(static fn (string $sql): bool => str_contains(strtolower($sql), 'from "customers"'));

    expect($customerQuery)->not->toBeNull()
        ->and(strtolower((string) $customerQuery))->not->toContain('credit_limit')
        ->and(strtolower((string) $customerQuery))->not->toContain('select *')
        ->and($cnListRes->json('data.0.customer_name'))->toBe('PT Customer W28')
        ->and($cnListRes->json('data.0.customer_npwp'))->toBe('01.234.567.8-901.000');

    // PDF Download filenames use A4PdfHelper::sanitizePdfFilename()
    DB::connection('pgsql_super_admin')->table('sales_invoices')
        ->where('id', $inv1Id)
        ->update(['invoice_number' => 'INV/2026/12/0099']);
    DB::connection('pgsql_super_admin')->table('credit_notes')
        ->where('id', $cn1Id)
        ->update(['cn_number' => 'CN/2026/12/0099']);

    $expectedInvFilename = A4PdfHelper::sanitizePdfFilename('INV/2026/12/0099', 'sales-invoice');
    $expectedCnFilename = A4PdfHelper::sanitizePdfFilename('CN/2026/12/0099', 'credit-note');

    $invPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/invoices/{$inv1Id}/pdf")
        ->assertOk();
    expect($invPdfRes->headers->get('Content-Disposition'))->toBe('attachment; filename="'.$expectedInvFilename.'"');

    $cnPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/sales/credit-notes/{$cn1Id}/pdf")
        ->assertOk();
    expect($cnPdfRes->headers->get('Content-Disposition'))->toBe('attachment; filename="'.$expectedCnFilename.'"');
});
