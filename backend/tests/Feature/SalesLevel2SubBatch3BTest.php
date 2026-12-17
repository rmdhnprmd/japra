<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\ChartOfAccount;
use App\Models\CostCenter;
use App\Models\Customer;
use App\Models\Department;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\NsfpAllocation;
use App\Models\Product;
use App\Models\SalesOrderLine;
use App\Models\Tenant;
use App\Models\User;
use App\Models\WithholdingTaxCertificate;
use App\Services\Accounting\SystemCoaCatalog;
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

/**
 * @return array{
 *   tenant: Tenant,
 *   business_unit_id: string,
 *   branch_a: Branch,
 *   branch_b: Branch,
 *   ta: User,
 *   acc_email: string,
 *   acc2_email: string,
 *   bm_email: string,
 *   sales_email: string,
 *   sales_b_email: string,
 *   wh_email: string,
 *   second_tenant_id: string
 * }
 */
function bootstrapSubBatch3BTenant(mixed $test, string $suffix = 'A'): array
{
    $email = 'sb3b.'.strtolower($suffix).'.ta@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => "SubBatch3B TA {$suffix}",
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => "PT SubBatch3B {$suffix}",
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = 'sb3b-'.strtolower($suffix).'-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT SubBatch3B {$suffix}",
            'display_name' => "SubBatch3B {$suffix}",
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'PROJECTS'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'SALES_STAFF', 'WAREHOUSE_STAFF'],
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update([
            'status' => 'ACTIVE',
            'subscription_tier' => 'BUSINESS',
        ]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => (string) $step2->json('business_unit.id'),
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ])
        ->assertStatus(201);

    // Seed system COA
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();
    $branchAId = (string) $step3->json('branch.id');

    $accEmail = 'sb3b.'.strtolower($suffix).'.acc@example.test';
    $acc2Email = 'sb3b.'.strtolower($suffix).'.acc2@example.test';
    $bmEmail = 'sb3b.'.strtolower($suffix).'.bm@example.test';
    $salesEmail = 'sb3b.'.strtolower($suffix).'.sales@example.test';
    $salesBEmail = 'sb3b.'.strtolower($suffix).'.salesb@example.test';
    $whEmail = 'sb3b.'.strtolower($suffix).'.wh@example.test';
    $branchBId = (string) $branchBRes->json('branch.id');

    foreach ([
        ['Accountant JKT 1', $accEmail, 'ACCOUNTANT', $branchAId],
        ['Accountant JKT 2', $acc2Email, 'ACCOUNTANT', $branchAId],
        ['Branch Manager JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId],
        ['Sales JKT', $salesEmail, 'SALES_STAFF', $branchAId],
        ['Sales BDG', $salesBEmail, 'SALES_STAFF', $branchBId],
        ['Warehouse JKT', $whEmail, 'WAREHOUSE_STAFF', $branchAId],
    ] as [$fullName, $memberEmail, $roleCode, $memberBranchId]) {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $fullName,
                'credential_method' => 'EMAIL',
                'email' => $memberEmail,
                'branch_id' => $memberBranchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    }

    $otherTenantId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $otherTenantId,
        'legal_name' => 'PT Tenant Lain 3B',
        'display_name' => 'Tenant Lain 3B',
        'slug' => 'other3b-'.substr($otherTenantId, 0, 8),
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    return [
        'tenant' => Tenant::query()->findOrFail($tenantId),
        'business_unit_id' => (string) $step2->json('business_unit.id'),
        'branch_a' => Branch::query()->findOrFail($branchAId),
        'branch_b' => Branch::query()->findOrFail((string) $branchBRes->json('branch.id')),
        'ta' => User::query()->findOrFail($taUserId),
        'acc_email' => $accEmail,
        'acc2_email' => $acc2Email,
        'bm_email' => $bmEmail,
        'sales_email' => $salesEmail,
        'sales_b_email' => $salesBEmail,
        'wh_email' => $whEmail,
        'second_tenant_id' => $otherTenantId,
    ];
}

function loginSubBatch3BActor(mixed $test, string $email): void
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

/** @return array<string, string> */
function sb3bHeaders(string $branchId, bool $idempotent = false): array
{
    $headers = [
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $branchId,
    ];
    if ($idempotent) {
        $headers['Idempotency-Key'] = Uuid::v7()->toRfc4122();
    }

    return $headers;
}

test('L2-SLS-01: supports multi-DO partial invoicing, multi-termin progress invoicing, over-invoicing guard, draft cancel release, analytic dimensions & multi-currency', function (): void {
    $env = bootstrapSubBatch3BTenant($this, 'SLS01');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $today = now('Asia/Jakarta')->toDateString();

    $costCenter = CostCenter::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'code' => 'CC-SALES-01',
        'name' => 'Enterprise Sales CC',
        'center_type' => 'PROFIT_CENTER',
        'is_active' => true,
    ]);
    $department = Department::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'code' => 'DEPT-B2B',
        'name' => 'B2B Distribution',
        'is_active' => true,
    ]);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-PARTIAL',
        'name' => 'PT Distribusi Parsial',
        'phone_number' => '0812000111',
        'payment_terms_days' => 30,
        'credit_limit' => 500000000,
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-PART-01',
        'name' => 'Server Rack 42U',
        'base_uom' => 'UNIT',
        'default_sell_price' => '1000000.0000',
        'tax_rate' => '0.11',
        'is_stock_tracked' => true,
    ]);

    BranchProductStock::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $product->id,
        'on_hand_qty' => '50.0000',
        'committed_qty' => '0.0000',
        'in_transit_qty' => '0.0000',
        'avg_unit_cost' => '600000.0000',
    ]);

    // Part A: 1 SO (qty 10) -> 2 DOs (4 + 6) -> 2 DO_BASED Invoices -> Over-invoicing blocked
    loginSubBatch3BActor($this, $env['sales_email']);
    $soRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'payment_terms_type' => 'CASH',
            'lines' => [
                ['product_id' => $product->id, 'ordered_qty' => 10, 'unit_price' => 1000000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    $soId = (string) $soRes->json('data.id');
    $soLineId = (string) $soRes->json('data.lines.0.id');

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/sales/orders/{$soId}/submit", [])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'CONFIRMED');

    // Warehouse dispatches DO-1 (qty 4) & DO-2 (qty 6)
    loginSubBatch3BActor($this, $env['wh_email']);
    $do1Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 4]],
        ])
        ->assertStatus(201);
    $do1Id = (string) $do1Res->json('data.id');

    $do2Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/inventory/delivery-orders', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'lines' => [['sales_order_line_id' => $soLineId, 'qty' => 6]],
        ])
        ->assertStatus(201);
    $do2Id = (string) $do2Res->json('data.id');

    // Accountant creates Draft DO_BASED invoice for DO-1, cancels it, verifies invoiced_qty released
    loginSubBatch3BActor($this, $env['acc_email']);
    $draftDo1 = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'invoice_mode' => 'DO_BASED',
            'delivery_order_id' => $do1Id,
            'due_date' => now()->addDays(14)->toDateString(),
            'save_as_draft' => true,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.invoice_mode', 'DO_BASED');
    $draftDo1Id = (string) $draftDo1->json('data.id');

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/sales/invoices/{$draftDo1Id}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'VOIDED');

    expect((float) SalesOrderLine::query()->findOrFail($soLineId)->invoiced_qty)->toBe(0.0);

    // Issue Invoice 1 for DO-1 (qty 4 -> 4,440,000)
    $inv1Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'invoice_mode' => 'DO_BASED',
            'delivery_order_id' => $do1Id,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.status', 'ISSUED')
        ->assertJsonPath('data.invoice_mode', 'DO_BASED');
    expect((float) $inv1Res->json('data.total_amount'))->toBe(4440000.0);

    // Attempting to re-invoice DO-1 is rejected with SO_OVER_INVOICING
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'invoice_mode' => 'DO_BASED',
            'delivery_order_id' => $do1Id,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'SO_OVER_INVOICING');

    // Issue Invoice 2 for DO-2 (qty 6 -> 6,660,000) -> SO becomes INVOICED
    $inv2Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'invoice_mode' => 'DO_BASED',
            'delivery_order_id' => $do2Id,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.status', 'ISSUED');
    expect((float) $inv2Res->json('data.total_amount'))->toBe(6660000.0);

    // 3rd invoice on fully invoiced SO is blocked
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soId,
            'due_date' => now()->addDays(14)->toDateString(),
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'SO_NOT_INVOICABLE');

    // Part B: USD Multi-Currency SO with 3 Progress Termins (30% + 40% + 30%) + Analytic Dimensions
    loginSubBatch3BActor($this, $env['sales_email']);
    $soUsdRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'payment_terms_type' => 'CASH',
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['product_id' => $product->id, 'ordered_qty' => 2, 'unit_price' => 500, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    $soUsdId = (string) $soUsdRes->json('data.id');

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/sales/orders/{$soUsdId}/submit", [])
        ->assertStatus(200);

    loginSubBatch3BActor($this, $env['acc_email']);
    $t1 = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soUsdId,
            'invoice_mode' => 'PROGRESS_TERMIN',
            'progress_percent' => 30,
            'progress_label' => 'DP 30%',
            'cost_center_id' => $costCenter->id,
            'department_id' => $department->id,
            'due_date' => $today,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.invoice_mode', 'PROGRESS_TERMIN');
    expect((float) $t1->json('data.total_amount'))->toBe(300.0)
        ->and((float) $t1->json('data.base_amount'))->toBe(4500000.0)
        ->and($t1->json('data.cost_center_id'))->toBe($costCenter->id);

    // Verify GL journal preserved dimensions & IDR base amount
    $t1Id = (string) $t1->json('data.id');
    $jeLine = JournalEntryLine::query()
        ->whereHas('journalEntry', fn ($q) => $q->where('source_type', 'SALES_INVOICE')->where('source_id', $t1Id))
        ->firstOrFail();
    expect($jeLine->cost_center_id)->toBe($costCenter->id)
        ->and($jeLine->department_id)->toBe($department->id);

    $t2 = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soUsdId,
            'invoice_mode' => 'PROGRESS_TERMIN',
            'progress_percent' => 40,
            'progress_label' => 'Termin 2 (40%)',
            'due_date' => $today,
        ])
        ->assertStatus(201);
    expect((float) $t2->json('data.total_amount'))->toBe(400.0);

    // Over-invoicing > 100% (asking 35% when 30% remains) must fail with 422 SO_OVER_INVOICING
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soUsdId,
            'invoice_mode' => 'PROGRESS_TERMIN',
            'progress_percent' => 35,
            'due_date' => $today,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'SO_OVER_INVOICING');

    $t3 = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'sales_order_id' => $soUsdId,
            'invoice_mode' => 'PROGRESS_TERMIN',
            'progress_percent' => 30,
            'progress_label' => 'Pelunasan 30%',
            'due_date' => $today,
        ])
        ->assertStatus(201);
    expect((float) $t3->json('data.total_amount'))->toBe(300.0);
});

test('L2-SLS-02: resolves deterministic Price List priority (Customer Contract > Group > Tiered Qty > Branch > Default) and auto-fills SQ/SO/POS', function (): void {
    $env = bootstrapSubBatch3BTenant($this, 'SLS02');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $today = now('Asia/Jakarta')->toDateString();

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-PRC-01',
        'name' => 'Industrial Pump',
        'base_uom' => 'UNIT',
        'default_sell_price' => '100000.0000',
        'tax_rate' => '0.11',
        'is_stock_tracked' => false,
    ]);

    loginSubBatch3BActor($this, $env['sales_email']);

    // 1. Create Customer Group & assign to Customer B
    $grpRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/customer-groups', [
            'code' => 'VIP-RESELLER',
            'name' => 'VIP Reseller Group',
            'default_discount_percent' => 5,
        ])
        ->assertStatus(201);
    $groupId = (string) $grpRes->json('data.id');

    $custContractRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-CONTRACT',
            'name' => 'PT Kontrak Khusus',
            'customer_group_id' => $groupId,
            'pic_name' => 'Siti',
            'contact_email' => 'siti@kontrak.test',
            'phone_number' => '081111222',
        ])
        ->assertStatus(201);
    $custContractId = (string) $custContractRes->json('data.id');

    $custGroupRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-GROUP',
            'name' => 'PT Grup Reseller',
            'customer_group_id' => $groupId,
            'pic_name' => 'Budi',
            'contact_email' => 'budi@grup.test',
            'phone_number' => '081111333',
        ])
        ->assertStatus(201);
    $custGroupId = (string) $custGroupRes->json('data.id');

    $custRegularRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/customers', [
            'code' => 'CUST-REG',
            'name' => 'PT Reguler',
            'pic_name' => 'Andi',
            'contact_email' => 'andi@reg.test',
            'phone_number' => '081111444',
        ])
        ->assertStatus(201);
    $custRegularId = (string) $custRegularRes->json('data.id');

    // 2. Seed Price Lists across all 4 tiers + an expired contract + USD contract
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'PL-BRANCH-JKT',
            'name' => 'Jakarta Branch Base',
            'scope_type' => 'BRANCH',
            'branch_id' => $branchId,
            'currency_code' => 'IDR',
            'items' => [
                ['product_id' => $product->id, 'min_qty' => 1, 'unit_price' => 95000],
            ],
        ])
        ->assertStatus(201);

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'PL-TIER-VOL',
            'name' => 'Wholesale Volume Tiers',
            'scope_type' => 'GENERAL',
            'currency_code' => 'IDR',
            'items' => [
                ['product_id' => $product->id, 'min_qty' => 10, 'unit_price' => 88000],
                ['product_id' => $product->id, 'min_qty' => 50, 'unit_price' => 82000],
            ],
        ])
        ->assertStatus(201);

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'PL-GRP-VIP',
            'name' => 'VIP Reseller Price List',
            'scope_type' => 'CUSTOMER_GROUP',
            'customer_group_id' => $groupId,
            'currency_code' => 'IDR',
            'items' => [
                ['product_id' => $product->id, 'min_qty' => 1, 'unit_price' => 80000],
            ],
        ])
        ->assertStatus(201);

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'PL-CUST-CONTRACT',
            'name' => 'Special Contract PT Kontrak',
            'scope_type' => 'CUSTOMER_CONTRACT',
            'customer_id' => $custContractId,
            'currency_code' => 'IDR',
            'valid_from' => now()->subDays(2)->toDateString(),
            'valid_to' => now()->addDays(30)->toDateString(),
            'items' => [
                ['product_id' => $product->id, 'min_qty' => 1, 'unit_price' => 72000],
            ],
        ])
        ->assertStatus(201);

    // Expired contract should be ignored
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'PL-CUST-EXPIRED',
            'name' => 'Expired Promo',
            'scope_type' => 'CUSTOMER_CONTRACT',
            'customer_id' => $custGroupId,
            'currency_code' => 'IDR',
            'valid_from' => '2020-01-01',
            'valid_to' => '2020-12-31',
            'items' => [
                ['product_id' => $product->id, 'min_qty' => 1, 'unit_price' => 50000],
            ],
        ])
        ->assertStatus(201);

    // 3. Verify deterministic priority via API
    // Tier 1: Customer Contract (72,000) beats Customer Group (80,000) & Volume (82,000)
    $r1 = $this->withHeaders(sb3bHeaders($branchId))
        ->postJson('https://app.japra.com/api/sales/price-lists/resolve', [
            'branch_id' => $branchId,
            'customer_id' => $custContractId,
            'currency_code' => 'IDR',
            'lines' => [['product_id' => $product->id, 'qty' => 50]],
        ])
        ->assertStatus(200);
    expect((float) $r1->json('data.0.unit_price'))->toBe(72000.0)
        ->and($r1->json('data.0.source_tier'))->toBe('CUSTOMER_CONTRACT');

    // Tier 2: Customer Group (80,000) beats Expired Contract (50,000) & Tiered Volume (88,000)
    $r2 = $this->withHeaders(sb3bHeaders($branchId))
        ->postJson('https://app.japra.com/api/sales/price-lists/resolve', [
            'branch_id' => $branchId,
            'customer_id' => $custGroupId,
            'currency_code' => 'IDR',
            'lines' => [['product_id' => $product->id, 'qty' => 15]],
        ])
        ->assertStatus(200);
    expect((float) $r2->json('data.0.unit_price'))->toBe(80000.0)
        ->and($r2->json('data.0.source_tier'))->toBe('CUSTOMER_GROUP');

    // Tier 3: Tiered Volume (qty 10 -> 88,000, qty 50 -> 82,000) beats Branch (95,000)
    $r3 = $this->withHeaders(sb3bHeaders($branchId))
        ->postJson('https://app.japra.com/api/sales/price-lists/resolve', [
            'branch_id' => $branchId,
            'customer_id' => $custRegularId,
            'currency_code' => 'IDR',
            'lines' => [
                ['product_id' => $product->id, 'qty' => 10],
                ['product_id' => $product->id, 'qty' => 50],
            ],
        ])
        ->assertStatus(200);
    expect((float) $r3->json('data.0.unit_price'))->toBe(88000.0)
        ->and($r3->json('data.0.source_tier'))->toBe('TIERED_VOLUME')
        ->and((float) $r3->json('data.1.unit_price'))->toBe(82000.0);

    // Tier 4: Branch Price List (qty 1 -> 95,000) beats Default (100,000)
    $r4 = $this->withHeaders(sb3bHeaders($branchId))
        ->postJson('https://app.japra.com/api/sales/price-lists/resolve', [
            'branch_id' => $branchId,
            'customer_id' => $custRegularId,
            'currency_code' => 'IDR',
            'lines' => [['product_id' => $product->id, 'qty' => 1]],
        ])
        ->assertStatus(200);
    expect((float) $r4->json('data.0.unit_price'))->toBe(95000.0)
        ->and($r4->json('data.0.source_tier'))->toBe('BRANCH');

    // Tier 5: Branch B has no Branch list and qty 1 -> falls back to Default Product Price (100,000)
    loginSubBatch3BActor($this, $env['sales_b_email']);
    $r5 = $this->withHeaders(sb3bHeaders($env['branch_b']->id))
        ->postJson('https://app.japra.com/api/sales/price-lists/resolve', [
            'branch_id' => $env['branch_b']->id,
            'customer_id' => $custRegularId,
            'currency_code' => 'IDR',
            'lines' => [['product_id' => $product->id, 'qty' => 1]],
        ])
        ->assertStatus(200);
    expect((float) $r5->json('data.0.unit_price'))->toBe(100000.0)
        ->and($r5->json('data.0.source_tier'))->toBe('DEFAULT_PRODUCT');

    // 4. Verify automatic price resolution inside SQ, SO (when unit_price omitted), and POS endpoint
    loginSubBatch3BActor($this, $env['sales_email']);
    $sqAuto = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'branch_id' => $branchId,
            'customer_id' => $custContractId,
            'valid_until' => now()->addDays(7)->toDateString(),
            'lines' => [['product_id' => $product->id, 'qty' => 2, 'tax_rate' => 0]],
        ])
        ->assertStatus(201);
    expect((float) $sqAuto->json('data.lines.0.unit_price'))->toBe(72000.0)
        ->and((float) $sqAuto->json('data.total_amount'))->toBe(144000.0);

    $soAuto = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $custRegularId,
            'payment_terms_type' => 'CASH',
            'lines' => [['product_id' => $product->id, 'ordered_qty' => 10, 'tax_rate' => 0]],
        ])
        ->assertStatus(201);
    expect((float) $soAuto->json('data.lines.0.unit_price'))->toBe(88000.0)
        ->and((float) $soAuto->json('data.total_amount'))->toBe(880000.0);

    // POS terminal resolution endpoint
    loginSubBatch3BActor($this, $env['bm_email']);
    $posRes = $this->withHeaders(sb3bHeaders($branchId))
        ->postJson('https://app.japra.com/api/pos/prices/resolve', [
            'branch_id' => $branchId,
            'customer_id' => $custGroupId,
            'product_id' => $product->id,
            'qty' => 1,
        ])
        ->assertStatus(200);
    expect((float) $posRes->json('data.0.unit_price'))->toBe(80000.0);
});

test('L2-SLS-03: allocates sequential NSFP, exports e-Faktur CSV & Coretax XML reconciled to SPT PPN 1111, and posts balanced AR Receipt with PPh 23 / 4(2) & FX', function (): void {
    $env = bootstrapSubBatch3BTenant($this, 'SLS03');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $today = now('Asia/Jakarta')->toDateString();
    $periodYm = substr($today, 0, 7);

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-TAX',
        'name' => 'PT Pemotong PPh 23',
        'tax_id_npwp' => '01.234.567.8-901.000',
        'phone_number' => '0813000999',
        'payment_terms_days' => 30,
        'credit_limit' => 500000000,
    ]);

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-SVC-01',
        'name' => 'Jasa Maintenance Server',
        'base_uom' => 'LOT',
        'default_sell_price' => '10000000.0000',
        'tax_rate' => '0.11',
        'is_stock_tracked' => false,
    ]);

    loginSubBatch3BActor($this, $env['acc_email']);

    // Create Bank accounts (IDR + USD)
    $bankCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::BANK)->firstOrFail();
    $idrBankId = (string) $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchId,
            'coa_id' => $bankCoa->id,
            'name' => 'BCA IDR Ops',
            'account_type' => 'BANK',
            'bank_name' => 'BCA',
            'account_number' => '111-IDR-001',
            'currency_code' => 'IDR',
            'opening_balance' => 0,
        ])
        ->assertStatus(201)
        ->json('data.id');

    $usdBankId = (string) $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchId,
            'coa_id' => $bankCoa->id,
            'name' => 'BCA USD Ops',
            'account_type' => 'BANK',
            'bank_name' => 'BCA',
            'account_number' => '222-USD-001',
            'currency_code' => 'USD',
            'opening_balance' => 0,
        ])
        ->assertStatus(201)
        ->json('data.id');

    // 1. Register NSFP range with quota of 2 numbers (1..2)
    $poolRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/nsfp-allocations', [
            'branch_id' => $branchId,
            'fiscal_year' => (int) substr($today, 0, 4),
            'transaction_code' => '010',
            'prefix' => '010.000-26.',
            'start_number' => 1,
            'end_number' => 2,
            'zero_pad_length' => 8,
        ])
        ->assertStatus(201);
    $poolId = (string) $poolRes->json('data.id');

    // 2. Issue 2 taxable IDR invoices -> sequentially consume 00000001 and 00000002
    $inv1Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => $today,
            'auto_allocate_nsfp' => true,
            'lines' => [
                ['product_id' => $product->id, 'description' => 'Jasa Maintenance Bulan 1', 'qty' => 1, 'unit_price' => 10000000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    $inv1Id = (string) $inv1Res->json('data.id');
    expect($inv1Res->json('data.tax_invoice_no'))->toBe('010.000-26.00000001')
        ->and($inv1Res->json('data.nsfp_allocation_id'))->toBe($poolId);

    $inv2Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => $today,
            'auto_allocate_nsfp' => true,
            'lines' => [
                ['product_id' => $product->id, 'description' => 'Jasa Maintenance Bulan 2', 'qty' => 1, 'unit_price' => 5000000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    expect($inv2Res->json('data.tax_invoice_no'))->toBe('010.000-26.00000002');

    expect(NsfpAllocation::query()->findOrFail($poolId)->status)->toBe('EXHAUSTED');

    // 3rd taxable invoice requesting auto NSFP fails cleanly with NSFP_POOL_EXHAUSTED
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => $today,
            'auto_allocate_nsfp' => true,
            'lines' => [
                ['product_id' => $product->id, 'description' => 'Jasa Bulan 3', 'qty' => 1, 'unit_price' => 1000000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'NSFP_POOL_EXHAUSTED');

    // 3. Reconcile SPT Masa PPN 1111 + verify DJP e-Faktur CSV & Coretax XML exports
    $sptRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/tax-compliance/periods/calculate', [
            'branch_id' => $branchId,
            'period_ym' => $periodYm,
        ])
        ->assertStatus(200);
    expect((float) $sptRes->json('data.summary.vat_output_dpp'))->toBe(15000000.0)
        ->and((float) $sptRes->json('data.summary.vat_output_tax'))->toBe(1650000.0)
        ->and((int) $sptRes->json('data.summary.nsfp_allocated_count'))->toBe(2);

    $efakturCsv = $this->withHeaders(sb3bHeaders($branchId))
        ->get("https://app.japra.com/api/sales/nsfp-allocations/exports/efaktur-csv?branch_id={$branchId}&period_ym={$periodYm}")
        ->assertStatus(200)
        ->getContent();
    expect($efakturCsv)->toContain('010.000-26.00000001')->toContain('010.000-26.00000002');

    $coretaxXmlStr = (string) $this->withHeaders(sb3bHeaders($branchId))
        ->get("https://app.japra.com/api/sales/nsfp-allocations/exports/coretax-xml?branch_id={$branchId}&period_ym={$periodYm}")
        ->assertStatus(200)
        ->getContent();
    $xml = simplexml_load_string($coretaxXmlStr);
    expect($xml)->toBeInstanceOf(SimpleXMLElement::class)
        ->and($coretaxXmlStr)->toContain('010.000-26.00000001');

    // 4. Create USD invoice (DPP $1000 @ 15,000 = Rp 15,000,000) without NSFP (tax 0) for FX + PPh 4(2) test
    $invUsdRes = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => $today,
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'auto_allocate_nsfp' => false,
            'lines' => [
                ['product_id' => $product->id, 'description' => 'USD Lease Service', 'qty' => 1, 'unit_price' => 1000, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    $invUsdId = (string) $invUsdRes->json('data.id');

    // 5. Accountant #2 settles Inv1 (11,100,000) with PPh 23 2% of DPP (200,000) -> Cash 10,900,000 + PPh23 200,000 = 11,100,000
    loginSubBatch3BActor($this, $env['acc2_email']);
    $rcpt1Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/receipts', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'cash_bank_account_id' => $idrBankId,
            'payment_date' => $today,
            'transfer_reference' => 'TT-PPH23-001',
            'received_amount' => 10900000,
            'pph_withheld_amount' => 200000,
            'pph_tax_category' => 'PPH_23',
            'pph_tax_rate' => 2,
            'pph_certificate_number' => 'BP-23-2026-0001',
            'pph_certificate_date' => $today,
            'receipt_type' => 'INVOICE_PAYMENT',
            'allocations' => [
                ['sales_invoice_id' => $inv1Id, 'amount' => 11100000],
            ],
        ])
        ->assertStatus(201);
    $rcpt1Id = (string) $rcpt1Res->json('data.id');
    expect((float) $rcpt1Res->json('data.pph_withheld_amount'))->toBe(200000.0)
        ->and($rcpt1Res->json('data.pph_tax_category'))->toBe('PPH_23')
        ->and($rcpt1Res->json('data.pph_certificate_number'))->toBe('BP-23-2026-0001');

    // Verify Bank balance is ONLY cash received (10,900,000)
    $bankBalance = (float) DB::table('cash_bank_accounts')->where('id', $idrBankId)->value('balance');
    expect($bankBalance)->toBe(10900000.0);

    // Verify GL Journal: Dr Bank 10,900,000 + Dr Prepaid PPh23 (1152) 200,000 = Cr AR (1120) 11,100,000
    $je1 = JournalEntry::query()
        ->with('lines.account:id,code')
        ->where('source_type', 'CUSTOMER_RECEIPT')
        ->where('source_id', $rcpt1Id)
        ->firstOrFail();
    $drSum1 = round((float) $je1->lines->sum('debit'), 4);
    $crSum1 = round((float) $je1->lines->sum('credit'), 4);
    expect($drSum1)->toBe(11100000.0)
        ->and($crSum1)->toBe(11100000.0)
        ->and($je1->lines->pluck('account.code')->all())->toContain(SystemCoaCatalog::PREPAID_PPH_23);

    // Verify WithholdingTaxCertificate auto-created (PREPAID)
    $wtc1 = WithholdingTaxCertificate::query()->where('source_type', 'AR_RECEIPT')->where('source_id', $rcpt1Id)->first();
    expect($wtc1)->not->toBeNull()
        ->and($wtc1->direction)->toBe('PREPAID')
        ->and($wtc1->tax_category)->toBe('PPH_23')
        ->and((float) $wtc1->tax_amount)->toBe(200000.0);

    // 6. Settle USD Invoice ($1,000 @ 15,000 booked) with $900 cash + $100 PPh 4(2) @ 15,500 -> Realized FX Gain +500,000
    $rcpt2Res = $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/receipts', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'cash_bank_account_id' => $usdBankId,
            'payment_date' => $today,
            'transfer_reference' => 'TT-USD-PPH42-002',
            'received_amount' => 900,
            'pph_withheld_amount' => 100,
            'pph_tax_category' => 'PPH_4_2',
            'pph_tax_rate' => 10,
            'pph_certificate_number' => 'BP-42-2026-0009',
            'currency_code' => 'USD',
            'exchange_rate' => 15500,
            'receipt_type' => 'INVOICE_PAYMENT',
            'allocations' => [
                ['sales_invoice_id' => $invUsdId, 'amount' => 1000],
            ],
        ])
        ->assertStatus(201);
    $rcpt2Id = (string) $rcpt2Res->json('data.id');
    expect((float) $rcpt2Res->json('data.realized_fx_gain_loss'))->toBe(500000.0);

    $je2 = JournalEntry::query()
        ->with('lines.account:id,code')
        ->where('source_type', 'CUSTOMER_RECEIPT')
        ->where('source_id', $rcpt2Id)
        ->firstOrFail();
    $drSum2 = round((float) $je2->lines->sum('debit'), 4);
    $crSum2 = round((float) $je2->lines->sum('credit'), 4);
    expect($drSum2)->toBe(15500000.0)
        ->and($crSum2)->toBe(15500000.0)
        ->and($je2->lines->pluck('account.code')->all())->toContain(SystemCoaCatalog::PREPAID_PPH_4_2)
        ->and($je2->lines->pluck('account.code')->all())->toContain(SystemCoaCatalog::FX_GAIN);
});

test('FORCE RLS isolates customer_groups, price_lists, price_list_items, and nsfp_allocations across tenants', function (): void {
    $env = bootstrapSubBatch3BTenant($this, 'RLS3B');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;

    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-RLS-3B',
        'name' => 'RLS Guard Product',
        'base_uom' => 'PCS',
        'default_sell_price' => '50000.0000',
        'tax_rate' => '0.11',
        'is_stock_tracked' => false,
    ]);

    loginSubBatch3BActor($this, $env['acc_email']);
    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/customer-groups', [
            'code' => 'RLS-GRP',
            'name' => 'RLS Group',
        ])
        ->assertStatus(201);

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/price-lists', [
            'code' => 'RLS-PL',
            'name' => 'RLS Price List',
            'scope_type' => 'GENERAL',
            'items' => [['product_id' => $product->id, 'min_qty' => 1, 'unit_price' => 45000]],
        ])
        ->assertStatus(201);

    $this->withHeaders(sb3bHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/nsfp-allocations', [
            'branch_id' => $branchId,
            'fiscal_year' => 2026,
            'prefix' => '010.000-26.',
            'start_number' => 1,
            'end_number' => 10,
        ])
        ->assertStatus(201);

    foreach (['customer_groups', 'price_lists', 'price_list_items', 'nsfp_allocations'] as $table) {
        $unsetCount = RlsAndSodTestHarness::runAsRole('pgsql_read', null, static fn ($conn) => $conn->table($table)->count());
        $tenantCount = RlsAndSodTestHarness::runAsRole('pgsql_read', $tenantId, static fn ($conn) => $conn->table($table)->count());
        $otherCount = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['second_tenant_id'], static fn ($conn) => $conn->table($table)->count());

        expect($unsetCount)->toBe(0)
            ->and($tenantCount)->toBeGreaterThanOrEqual(1)
            ->and($otherCount)->toBe(0);
    }
});
