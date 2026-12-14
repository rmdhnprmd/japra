<?php

declare(strict_types=1);

use App\Actions\Sales\CreateSalesInvoiceAction;
use App\Actions\Sales\ManageCreditNoteAction;
use App\Models\BranchProductStock;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Role;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Sales\SalesDocumentTraceService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    Cache::flush();
});

function w29EnsurePostgresReady(mixed $test): void
{
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $test->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
}

function w29LoginAs(mixed $test, string $email): void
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
 * @return array{tenant_id: string, branch_id: string, accountant_email: string, sales_email: string, bm_email: string, customer_id: string, product_id: string}
 */
function w29BootstrapWorkspace(mixed $test): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "admin-w29-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'company_name' => "PT W29 Test {$run}",
            'full_name' => 'Admin W29',
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
        ]);
    $signup->assertCreated();
    $tenantId = (string) $signup->json('tenant.id');
    $slug = 'w29-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT W29 Test {$run}",
            'display_name' => "PT W29 Test {$run}",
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

    $accEmail = "acc-w29-{$run}@japra-test.id";
    $accUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Accountant W29',
        'email' => $accEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $accUser->roles()->attach($accRole->id, ['tenant_id' => $tenantId]);

    $salesEmail = "sales-w29-{$run}@japra-test.id";
    $salesUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Sales W29',
        'email' => $salesEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $salesUser->roles()->attach($salesRole->id, ['tenant_id' => $tenantId]);

    $bmEmail = "bm-w29-{$run}@japra-test.id";
    $bmUser = User::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Branch Manager W29',
        'email' => $bmEmail,
        'password_hash' => Hash::make('StrongPass#2026'),
        'status' => 'ACTIVE',
        'is_sample_data' => false,
    ]);
    $bmUser->roles()->attach($bmRole->id, ['tenant_id' => $tenantId]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-W29-01',
        'name' => 'PT Customer W29',
        'pic_name' => 'Budi',
        'contact_email' => 'budi@w29.test',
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
        'sku' => 'SKU-W29-01',
        'name' => 'Kopra Premium W29',
        'category' => 'GOODS',
        'base_uom' => 'PCS',
        'cost_price' => '100000.0000',
        'sell_price' => '250000.0000',
        'is_active' => true,
        'is_sample_data' => false,
    ]);

    BranchProductStock::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $product->id,
        'on_hand_qty' => '50.0000',
        'committed_qty' => '0.0000',
        'in_transit_qty' => '0.0000',
        'avg_unit_cost' => '100000.0000',
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'accountant_email' => $accEmail,
        'sales_email' => $salesEmail,
        'bm_email' => $bmEmail,
        'customer_id' => $customer->id,
        'product_id' => $product->id,
    ];
}

test('W2.9 suppresses DRAFT SO/CN reminders, gates SLS trace invoice links, and removes redundant trace queries', function (): void {
    w29EnsurePostgresReady($this);
    $ctx = w29BootstrapWorkspace($this);

    // 1. Sales Staff creates a DRAFT Sales Order -> no reminder in trace & POST /api/documents/reminders returns 422
    w29LoginAs($this, $ctx['sales_email']);

    $draftSoRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'payment_terms_type' => 'CASH',
            'lines' => [[
                'product_id' => $ctx['product_id'],
                'ordered_qty' => 2,
                'uom_name' => 'PCS',
                'unit_price' => 250000,
                'tax_rate' => 0,
            ]],
        ])
        ->assertCreated();
    $soId = (string) $draftSoRes->json('data.id');

    $soShowDraft = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soId}")
        ->assertOk();
    expect($soShowDraft->json('data.trace.steps.0.next_responsibility'))->toBeNull();
    expect($soShowDraft->json('data.trace.steps.0.reminder'))->toBeNull();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'SALES_ORDER',
            'document_id' => $soId,
            'stage_key' => 'so',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'STAGE_NOT_ACTIONABLE');

    // Submit CASH SO -> CONFIRMED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit", [])
        ->assertOk()
        ->assertJsonPath('data.status', 'CONFIRMED');

    // 2. Accountant creates & issues Sales Invoice from SO, then creates a DRAFT Credit Note
    w29LoginAs($this, $ctx['accountant_email']);

    $invRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $ctx['customer_id'],
            'sales_order_id' => $soId,
            'due_date' => now()->addDays(14)->toDateString(),
            'issue_immediately' => true,
        ])
        ->assertCreated();
    $invoiceId = (string) $invRes->json('data.id');
    $invoiceLineId = (string) $invRes->json('data.lines.0.id');

    // Sales Staff creates a DRAFT Credit Note -> DRAFT reminder suppressed & source invoice href gated null
    w29LoginAs($this, $ctx['sales_email']);

    $cnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/sales/credit-notes', [
            'sales_invoice_id' => $invoiceId,
            'reason' => 'W2.9 Draft CN Test',
            'lines' => [[
                'sales_invoice_line_id' => $invoiceLineId,
                'qty' => 1,
                'unit_price' => 250000,
                'return_condition' => 'PRICE_ADJUSTMENT',
            ]],
        ])
        ->assertCreated();
    $cnId = (string) $cnRes->json('data.id');

    $cnShowSales = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/credit-notes/{$cnId}")
        ->assertOk();
    expect($cnShowSales->json('data.trace.steps.1.next_responsibility'))->toBeNull();
    expect($cnShowSales->json('data.trace.steps.1.reminder'))->toBeNull();
    expect($cnShowSales->json('data.trace.steps.0.documents.0.href'))->toBeNull();

    // B-01 [BE] on Sales Order trace for Sales Staff -> null href on invoice pill
    $soShowSales = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/orders/{$soId}")
        ->assertOk();
    expect($soShowSales->json('data.trace.steps.2.documents.0.href'))->toBeNull();

    // 3. Accountant sees clickable /sales/invoices/{id}, DRAFT CN still rejects POST /api/documents/reminders,
    // and O-03 part 2 avoids redundant Tenant and salesOrder trace re-queries
    w29LoginAs($this, $ctx['accountant_email']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'CREDIT_NOTE',
            'document_id' => $cnId,
            'stage_key' => 'cn_approval',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'STAGE_NOT_ACTIONABLE');

    $conn = DB::connection();
    $conn->flushQueryLog();
    $conn->enableQueryLog();
    $invShowAcc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/invoices/{$invoiceId}")
        ->assertOk();
    $invQueries = $conn->getQueryLog();
    $conn->disableQueryLog();

    expect($invShowAcc->json('data.trace.steps.2.documents.0.href'))->toBe('/sales/invoices/'.$invoiceId);
    $invSoQueries = array_filter($invQueries, static fn (array $q): bool => str_contains((string) ($q['query'] ?? ''), 'from "sales_orders"'));
    // Exactly 1 sales_orders query (Controller API_RELATIONS eager load); 0 re-queries in resolveFullSalesOrder / loadOrderGraph
    expect(count($invSoQueries))->toBe(1);

    $cnShowAcc = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/sales/credit-notes/{$cnId}")
        ->assertOk();

    expect($cnShowAcc->json('data.trace.steps.0.documents.0.href'))->toBe('/sales/invoices/'.$invoiceId);

    // Direct trace calls with preloaded API_RELATIONS + controller-held Tenant issue 0 Tenant and 0 sales_orders queries
    $traceService = app(SalesDocumentTraceService::class);
    $tenantModel = Tenant::query()->findOrFail($ctx['tenant_id']);
    $accModel = User::query()->with('roles:id,code,name,base_built_in_code')->where('email', $ctx['accountant_email'])->firstOrFail();
    $loadedInv = SalesInvoice::query()->with(CreateSalesInvoiceAction::API_RELATIONS)->findOrFail($invoiceId);
    $loadedCn = CreditNote::query()->with(ManageCreditNoteAction::API_RELATIONS)->findOrFail($cnId);

    $conn->flushQueryLog();
    $conn->enableQueryLog();
    $traceService->forSalesInvoice($loadedInv, $accModel, $tenantModel);
    $traceService->forCreditNote($loadedCn, $accModel, $tenantModel);
    $directTraceQueries = $conn->getQueryLog();
    $conn->disableQueryLog();

    $directTenantQueries = array_filter($directTraceQueries, static fn (array $q): bool => str_contains((string) ($q['query'] ?? ''), 'from "tenants"'));
    $directSoQueries = array_filter($directTraceQueries, static fn (array $q): bool => str_contains((string) ($q['query'] ?? ''), 'from "sales_orders"'));
    expect(count($directTenantQueries))->toBe(0);
    expect(count($directSoQueries))->toBe(0);
});
