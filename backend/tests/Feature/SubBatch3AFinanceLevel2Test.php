<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Models\Product;
use App\Models\Project;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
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
 * Bootstraps an active BUSINESS-tier single-tenant workspace with separated Accountant, Sales, and Purchasing actors.
 *
 * @return array{
 *   tenant: Tenant,
 *   business_unit_id: string,
 *   branch_a: Branch,
 *   branch_b: Branch,
 *   ta: User,
 *   acc_email: string,
 *   acc2_email: string,
 *   sales_email: string,
 *   purch_email: string,
 *   second_tenant_id: string
 * }
 */
function bootstrapSubBatch3ATenant(mixed $test, string $suffix = 'A'): array
{
    $email = 'sb3a.'.strtolower($suffix).'.ta@example.test';
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => "SubBatch3A TA {$suffix}",
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => "PT SubBatch3A {$suffix}",
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = 'sb3a-'.strtolower($suffix).'-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT SubBatch3A {$suffix}",
            'display_name' => "SubBatch3A {$suffix}",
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
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'PURCHASING', 'SALES_STAFF'],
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
            'name' => 'Cabang Surabaya',
            'code' => 'SBY-02',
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

    $accEmail = 'sb3a.'.strtolower($suffix).'.acc@example.test';
    $acc2Email = 'sb3a.'.strtolower($suffix).'.acc2@example.test';
    $bmEmail = 'sb3a.'.strtolower($suffix).'.bm@example.test';
    $salesEmail = 'sb3a.'.strtolower($suffix).'.sales@example.test';
    $purchEmail = 'sb3a.'.strtolower($suffix).'.purch@example.test';

    foreach ([
        ['Accountant JKT 1', $accEmail, 'ACCOUNTANT'],
        ['Accountant JKT 2', $acc2Email, 'ACCOUNTANT'],
        ['Branch Manager JKT', $bmEmail, 'BRANCH_MANAGER'],
        ['Sales JKT', $salesEmail, 'SALES_STAFF'],
        ['Purchasing JKT', $purchEmail, 'PURCHASING'],
    ] as [$fullName, $memberEmail, $roleCode]) {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $fullName,
                'credential_method' => 'EMAIL',
                'email' => $memberEmail,
                'branch_id' => $branchAId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])
            ->assertStatus(201);
    }

    $otherTenantId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $otherTenantId,
        'legal_name' => 'PT Tenant Lain',
        'display_name' => 'Tenant Lain',
        'slug' => 'other-'.substr($otherTenantId, 0, 8),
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
        'purch_email' => $purchEmail,
        'second_tenant_id' => $otherTenantId,
    ];
}

function loginSubBatch3AActor(mixed $test, string $email): void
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
function sb3aHeaders(string $branchId, bool $idempotent = false): array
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

test('L2-FIN-01: Cost/Profit Centers, Departments & Projects CRUD, delete guard, GL dimension propagation, P&L/Account Ledger filtering & RLS', function (): void {
    $env = bootstrapSubBatch3ATenant($this, 'FIN01');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $today = now('Asia/Jakarta')->toDateString();

    loginSubBatch3AActor($this, $env['acc_email']);

    // 1. CRUD Cost Center & Profit Center
    $ccRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cost-centers', [
            'branch_id' => $branchId,
            'code' => 'CC-MKT',
            'name' => 'Marketing Operations',
            'center_type' => 'COST_CENTER',
        ])
        ->assertStatus(201);
    $ccId = (string) $ccRes->json('data.id');

    $pcRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cost-centers', [
            'branch_id' => $branchId,
            'code' => 'PC-ENT',
            'name' => 'Enterprise Sales Division',
            'center_type' => 'PROFIT_CENTER',
        ])
        ->assertStatus(201);
    $pcId = (string) $pcRes->json('data.id');

    $this->withHeaders(sb3aHeaders($branchId))
        ->patchJson("https://app.japra.com/api/finance/cost-centers/{$pcId}", [
            'name' => 'Enterprise Sales & Delivery',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.name', 'Enterprise Sales & Delivery');

    // 2. CRUD Department & Project
    $deptRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/departments', [
            'branch_id' => $branchId,
            'code' => 'DEPT-SLS',
            'name' => 'B2B Sales Department',
        ])
        ->assertStatus(201);
    $deptId = (string) $deptRes->json('data.id');

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-D1',
        'name' => 'PT Dimensi Pelanggan',
        'phone_number' => '0812345678',
        'payment_terms_days' => 30,
    ]);

    $project = Project::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'customer_id' => $customer->id,
        'project_code' => 'PRJ-001',
        'name' => 'ERP Rollout Phase 1',
        'status' => 'PROJECT_ACTIVE',
        'contract_value' => '15000000.0000',
        'created_by' => $env['ta']->id,
    ]);

    // 3. Post dimension-tagged entries via LedgerPostingService
    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);

    DB::transaction(static function () use ($ledger, $tenantId, $branchId, $env, $today, $pcId, $ccId, $deptId, $project): void {
        // Tagged to PC-ENT + DEPT-SLS + PRJ-001: Revenue 2,000,000
        $ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $env['ta']->id,
            sourceType: 'MANUAL',
            sourceId: null,
            description: 'Enterprise Project Revenue',
            lines: [
                ['coa_code' => SystemCoaCatalog::CASH, 'debit' => 2000000, 'cost_center_id' => $pcId, 'department_id' => $deptId, 'project_id' => $project->id],
                ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => 2000000, 'cost_center_id' => $pcId, 'department_id' => $deptId, 'project_id' => $project->id],
            ],
            postingDate: Carbon::parse($today),
        );

        // Tagged to CC-MKT: Operating Expense 500,000
        $ledger->post(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $env['ta']->id,
            sourceType: 'MANUAL',
            sourceId: null,
            description: 'Marketing Ad Spend',
            lines: [
                ['coa_code' => SystemCoaCatalog::OPERATING_EXPENSE, 'debit' => 500000, 'cost_center_id' => $ccId],
                ['coa_code' => SystemCoaCatalog::CASH, 'credit' => 500000, 'cost_center_id' => $ccId],
            ],
            postingDate: Carbon::parse($today),
        );
    });

    // 4. Delete guard prevents deleting in-use Cost Center & Department
    $this->withHeaders(sb3aHeaders($branchId))
        ->deleteJson("https://app.japra.com/api/finance/cost-centers/{$pcId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'DIMENSION_IN_USE');

    $this->withHeaders(sb3aHeaders($branchId))
        ->deleteJson("https://app.japra.com/api/finance/departments/{$deptId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'DIMENSION_IN_USE');

    // 5. P&L unfiltered vs filtered by cost_center_id, department_id, project_id
    $unfilteredPl = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/reports/profit-loss?branch_id={$branchId}&date_from={$today}&date_to={$today}")
        ->assertStatus(200);
    expect((float) $unfilteredPl->json('summary.net_profit'))->toBe(1500000.0);

    $pcPl = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/reports/profit-loss?branch_id={$branchId}&date_from={$today}&date_to={$today}&cost_center_id={$pcId}&department_id={$deptId}&project_id={$project->id}")
        ->assertStatus(200);
    expect((float) $pcPl->json('summary.total_revenue'))->toBe(2000000.0)
        ->and((float) $pcPl->json('summary.total_expenses'))->toBe(0.0)
        ->and((float) $pcPl->json('summary.net_profit'))->toBe(2000000.0);

    $ccPl = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/reports/profit-loss?branch_id={$branchId}&date_from={$today}&date_to={$today}&cost_center_id={$ccId}")
        ->assertStatus(200);
    expect((float) $ccPl->json('summary.total_revenue'))->toBe(0.0)
        ->and((float) $ccPl->json('summary.total_expenses'))->toBe(500000.0)
        ->and((float) $ccPl->json('summary.net_profit'))->toBe(-500000.0);

    // Export CSV with dimension filter
    $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/reports/profit-loss/csv?branch_id={$branchId}&date_from={$today}&date_to={$today}&cost_center_id={$pcId}")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');

    // 6. Account Ledger filtered by dimension (JSON, CSV, PDF)
    $coaCash = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::CASH)->firstOrFail();
    $ledgerFiltered = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/reports/account-ledger?coa_id={$coaCash->id}&date_from={$today}&date_to={$today}&project_id={$project->id}")
        ->assertStatus(200);
    expect(count($ledgerFiltered->json('entries')))->toBe(1)
        ->and((float) $ledgerFiltered->json('summary.closing_balance'))->toBe(2000000.0);

    $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/reports/account-ledger/pdf?coa_id={$coaCash->id}&date_from={$today}&date_to={$today}&cost_center_id={$pcId}")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');

    // 7. PostgreSQL RLS isolation on cost_centers & departments
    $otherCcCount = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['second_tenant_id'], static fn ($conn) => $conn->table('cost_centers')->count());
    $otherDeptCount = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['second_tenant_id'], static fn ($conn) => $conn->table('departments')->count());
    expect($otherCcCount)->toBe(0)
        ->and($otherDeptCount)->toBe(0);
});

test('L2-FIN-02: SPT Masa PPN 1111, e-Faktur CSV, Coretax XML, e-Bupot Unifikasi, Fiscal Reconciliation, PPh 25 & RLS', function (): void {
    $env = bootstrapSubBatch3ATenant($this, 'FIN02');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $periodYm = now('Asia/Jakarta')->format('Y-m');
    $fiscalYear = (int) now('Asia/Jakarta')->year;
    $today = now('Asia/Jakarta')->toDateString();

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-TAX',
        'name' => 'PT Wajib Pajak Pembeli',
        'tax_id_npwp' => '01.234.567.8-901.000',
        'phone_number' => '081111999',
        'payment_terms_days' => 30,
    ]);
    $supplier = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'SUPP-TAX',
        'name' => 'PT Pemasok PKP',
        'tax_id_npwp' => '02.345.678.9-012.000',
        'phone_number' => '082222999',
        'payment_terms_days' => 30,
    ]);

    // 1. Accountant issues Sales Invoice (DPP 1,000,000 + PPN 110,000) & Creditable / Non-Creditable Input VAT Bills
    loginSubBatch3AActor($this, $env['acc_email']);
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => now('Asia/Jakarta')->addDays(14)->toDateString(),
            'tax_invoice_no' => '010.000-26.00000001',
            'lines' => [
                ['description' => 'B2B Consulting Package', 'qty' => 1, 'unit_price' => 1000000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);

    // 2. Purchasing creates & submits Creditable & Non-Creditable Input VAT Bills
    loginSubBatch3AActor($this, $env['purch_email']);
    $billCred = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'branch_id' => $branchId,
            'supplier_id' => $supplier->id,
            'vendor_invoice_no' => 'VINV-CRED-01',
            'tax_invoice_no' => '010.000-26.99990001',
            'is_vat_creditable' => true,
            'due_date' => now('Asia/Jakarta')->addDays(14)->toDateString(),
            'lines' => [
                ['description' => 'Raw Material', 'qty' => 1, 'unit_price' => 500000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    $credId = (string) $billCred->json('data.id');
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/bills/{$credId}/submit")
        ->assertStatus(200);

    $billNonCred = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'branch_id' => $branchId,
            'supplier_id' => $supplier->id,
            'vendor_invoice_no' => 'VINV-NONCRED-02',
            'is_vat_creditable' => false,
            'due_date' => now('Asia/Jakarta')->addDays(14)->toDateString(),
            'lines' => [
                ['description' => 'Non-Creditable Catering', 'qty' => 1, 'unit_price' => 200000, 'tax_rate' => 0.11],
            ],
        ])
        ->assertStatus(201);
    $nonCredId = (string) $billNonCred->json('data.id');
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/bills/{$nonCredId}/submit")
        ->assertStatus(200);

    // 3. Accountant verifies both bills (3-way match / AP accrual posting) and runs Tax Compliance Center workflows
    loginSubBatch3AActor($this, $env['acc_email']);

    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/finance/ap/{$credId}/verify-3way")
        ->assertStatus(200);
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/finance/ap/{$nonCredId}/verify-3way")
        ->assertStatus(200);

    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/tax-compliance/mappings/seed-defaults')
        ->assertStatus(200);

    $mappingsRes = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson('https://app.japra.com/api/finance/tax-compliance/mappings')
        ->assertStatus(200);
    expect(count($mappingsRes->json('data')))->toBeGreaterThanOrEqual(3);

    // Verify Non-Creditable bill did not debit VAT_INPUT (1135)
    $vatInputCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::VAT_INPUT)->firstOrFail();
    $nonCredVatInputLines = JournalEntryLine::query()
        ->whereHas('journalEntry', static fn ($q) => $q->where('source_id', $nonCredId))
        ->where('coa_id', $vatInputCoa->id)
        ->count();
    expect($nonCredVatInputLines)->toBe(0);

    // Calculate & Submit SPT Masa PPN 1111 (prior compensation 5,000 => Net Payable = 110,000 - 55,000 - 5,000 = 50,000)
    $calcRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/tax-compliance/periods/calculate', [
            'branch_id' => $branchId,
            'period_ym' => $periodYm,
            'prior_period_compensation' => 5000,
        ])
        ->assertStatus(200);

    expect((float) $calcRes->json('data.summary.vat_output_tax'))->toBe(110000.0)
        ->and((float) $calcRes->json('data.summary.vat_input_creditable_tax'))->toBe(55000.0)
        ->and((float) $calcRes->json('data.summary.vat_input_non_creditable_tax'))->toBe(22000.0)
        ->and((float) $calcRes->json('data.summary.net_vat_payable'))->toBe(50000.0)
        ->and($calcRes->json('data.position'))->toBe('KURANG_BAYAR');

    $taxPeriodId = (string) $calcRes->json('data.tax_period.id');
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/finance/tax-compliance/periods/{$taxPeriodId}/submit", [
            'bpe_number' => 'BPE-2026-000123',
            'ntpn_number' => 'NTPN-2026-999888',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'SUBMITTED')
        ->assertJsonPath('data.bpe_number', 'BPE-2026-000123');

    // 4. Official DJP Exports: e-Faktur CSV (semicolon-delimited) & Coretax DJP XML
    $csvOutputRes = $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/exports/efaktur-csv?branch_id={$branchId}&period_ym={$periodYm}&direction=OUTPUT")
        ->assertStatus(200);
    expect($csvOutputRes->getContent())->toContain('FK;')->toContain('PT Wajib Pajak Pembeli');

    $csvInputRes = $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/exports/efaktur-csv?branch_id={$branchId}&period_ym={$periodYm}&direction=INPUT")
        ->assertStatus(200);
    expect($csvInputRes->getContent())->toContain('FM;')->toContain('PT Pemasok PKP');

    $coretaxXmlRes = $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/exports/coretax-xml?branch_id={$branchId}&period_ym={$periodYm}&direction=OUTPUT")
        ->assertStatus(200);
    $coretaxXml = simplexml_load_string((string) $coretaxXmlRes->getContent());
    expect($coretaxXml)->toBeInstanceOf(SimpleXMLElement::class)
        ->and($coretaxXml->getName())->toBe('TaxInvoiceBulk');

    // 5. e-Bupot Unifikasi CRUD & CSV/XML Exports
    $bupotRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/tax-compliance/ebupot', [
            'branch_id' => $branchId,
            'period_ym' => $periodYm,
            'direction' => 'PAYABLE',
            'tax_category' => 'PPH_23',
            'tax_object_code' => '24-104-01',
            'certificate_date' => $today,
            'counterparty_type' => 'SUPPLIER',
            'counterparty_id' => $supplier->id,
            'counterparty_name' => $supplier->name,
            'counterparty_npwp' => $supplier->tax_id_npwp,
            'dpp_amount' => 10000000,
            'tax_rate' => 2,
        ])
        ->assertStatus(201);
    expect((float) $bupotRes->json('data.tax_amount'))->toBe(200000.0);

    $ebupotCsv = $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/ebupot/export-csv?branch_id={$branchId}&period_ym={$periodYm}")
        ->assertStatus(200);
    expect($ebupotCsv->getContent())->toContain('24-104-01')->toContain('200000');

    $ebupotXmlRes = $this->withHeaders(sb3aHeaders($branchId))
        ->get("https://app.japra.com/api/finance/tax-compliance/ebupot/export-xml?branch_id={$branchId}&period_ym={$periodYm}")
        ->assertStatus(200);
    $ebupotXml = simplexml_load_string((string) $ebupotXmlRes->getContent());
    expect($ebupotXml)->toBeInstanceOf(SimpleXMLElement::class);

    // 6. Corporate Tax Fiscal Reconciliation & PPh 25 Installment Estimate
    $expenseCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::OPERATING_EXPENSE)->firstOrFail();
    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/tax-compliance/fiscal-reconciliation/items', [
            'branch_id' => $branchId,
            'fiscal_year' => $fiscalYear,
            'coa_id' => $expenseCoa->id,
            'adjustment_type' => 'POSITIVE_PERMANENT',
            'amount' => 12000000,
            'tax_basis_reference' => 'Pasal 9 ayat (1) UU PPh — Natura/Entertaintment',
        ])
        ->assertStatus(201);

    $fiscalRes = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/tax-compliance/fiscal-reconciliation?branch_id={$branchId}&fiscal_year={$fiscalYear}")
        ->assertStatus(200);
    expect((float) $fiscalRes->json('data.summary.total_positive_adjustments'))->toBe(12000000.0);

    $pph25Res = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/tax-compliance/pph25-estimate?branch_id={$branchId}&fiscal_year={$fiscalYear}")
        ->assertStatus(200);
    expect($pph25Res->json('data'))->toHaveKeys(['fiscal_year', 'monthly_pph25_installment', 'pph25_annual_base']);

    // 7. PostgreSQL RLS isolation on all new tax compliance tables
    foreach (['tax_periods', 'tax_mappings', 'withholding_tax_certificates', 'fiscal_reconciliation_items'] as $table) {
        $otherCount = RlsAndSodTestHarness::runAsRole('pgsql_read', $env['second_tenant_id'], static fn ($conn) => $conn->table($table)->count());
        expect($otherCount)->toBe(0);
    }
});

test('L2-FIN-03: Multi-Currency BI JISDOR rate resolution, USD Sales/Purchase cycle & Realized FX Gain/Loss auto GL posting', function (): void {
    $env = bootstrapSubBatch3ATenant($this, 'FIN03');
    $tenantId = $env['tenant']->id;
    $branchId = $env['branch_a']->id;
    $today = now('Asia/Jakarta')->toDateString();

    $customer = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'CUST-USD',
        'name' => 'Global Exporter Pte Ltd',
        'phone_number' => '0819000111',
        'payment_terms_days' => 30,
    ]);
    $supplier = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'code' => 'SUPP-USD',
        'name' => 'Singapore Tech Supplies',
        'phone_number' => '0819000222',
        'payment_terms_days' => 30,
    ]);
    $product = Product::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'business_unit_id' => $env['business_unit_id'],
        'sku' => 'SKU-USD-01',
        'name' => 'Cloud Appliance License',
        'base_uom' => 'UNIT',
        'default_sell_price' => '100.0000',
        'tax_rate' => '0.00',
        'is_stock_tracked' => false,
    ]);

    // 1. Accountant resolves BI JISDOR rate + creates USD Bank Account
    loginSubBatch3AActor($this, $env['acc_email']);

    Http::fake([
        'https://www.bi.go.id/*' => Http::response(
            '<DataSet><diffgram><NewDataSet><Table><nilai>16150</nilai><tgl_subkursasing>'.$today.'</tgl_subkursasing></Table></NewDataSet></diffgram></DataSet>',
            200,
            ['Content-Type' => 'application/xml'],
        ),
    ]);

    $rateRes = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/multi-currency/resolve-rate?currency_code=USD&transaction_date={$today}")
        ->assertStatus(200);
    expect((float) $rateRes->json('data.exchange_rate'))->toBe(16150.0)
        ->and($rateRes->json('data.source'))->toBe('BI_JISDOR');

    $overrideRes = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/multi-currency/resolve-rate?currency_code=USD&transaction_date={$today}&override_rate=15500")
        ->assertStatus(200);
    expect((float) $overrideRes->json('data.exchange_rate'))->toBe(15500.0)
        ->and($overrideRes->json('data.source'))->toBe('OVERRIDE');

    $bankCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::BANK)->firstOrFail();
    $usdBankRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchId,
            'coa_id' => $bankCoa->id,
            'name' => 'BCA USD Nostro',
            'account_type' => 'BANK',
            'bank_name' => 'BCA',
            'account_number' => '888-USD-001',
            'currency_code' => 'USD',
            'opening_balance' => 0,
        ])
        ->assertStatus(201);
    $usdBankId = (string) $usdBankRes->json('data.id');
    expect($usdBankRes->json('data.currency_code'))->toBe('USD');

    // 2. Sales actor creates USD SQ -> SO -> Invoice (@ 15,000 => IDR 1,500,000) & AR Receipt (@ 15,500 => +50,000 FX Gain)
    loginSubBatch3AActor($this, $env['sales_email']);

    $sqRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/quotations', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'valid_until' => now('Asia/Jakarta')->addDays(7)->toDateString(),
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['product_id' => $product->id, 'qty' => 1, 'unit_price' => 100, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    expect($sqRes->json('data.currency_code'))->toBe('USD')
        ->and((float) $sqRes->json('data.base_amount'))->toBe(1500000.0);

    $soRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/orders', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'payment_terms_type' => 'CREDIT',
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['product_id' => $product->id, 'ordered_qty' => 1, 'unit_price' => 100, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    expect($soRes->json('data.currency_code'))->toBe('USD')
        ->and((float) $soRes->json('data.base_amount'))->toBe(1500000.0);

    // Accountant #1 issues Sales Invoice (@ 15,000 => IDR 1,500,000) while Accountant #2 settles AR Receipt (@ 15,500 => +50,000 FX Gain) per SoD
    loginSubBatch3AActor($this, $env['acc_email']);
    $invRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/invoices', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'due_date' => now('Asia/Jakarta')->addDays(30)->toDateString(),
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['product_id' => $product->id, 'description' => 'USD Cloud Service', 'qty' => 1, 'unit_price' => 100, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    $invId = (string) $invRes->json('data.id');
    expect($invRes->json('data.currency_code'))->toBe('USD')
        ->and((float) $invRes->json('data.base_amount'))->toBe(1500000.0);

    // Accountant #2 records AR Receipt @ 15,500 => Realized FX Gain = +50,000 (credit COA 4205)
    loginSubBatch3AActor($this, $env['acc2_email']);
    $rcptRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/sales/receipts', [
            'branch_id' => $branchId,
            'customer_id' => $customer->id,
            'cash_bank_account_id' => $usdBankId,
            'payment_date' => $today,
            'transfer_reference' => 'TT-USD-GAIN-01',
            'received_amount' => 100,
            'currency_code' => 'USD',
            'exchange_rate' => 15500,
            'receipt_type' => 'INVOICE_PAYMENT',
            'allocations' => [
                ['sales_invoice_id' => $invId, 'amount' => 100],
            ],
        ])
        ->assertStatus(201);
    $rcptId = (string) $rcptRes->json('data.id');
    expect((float) $rcptRes->json('data.base_amount'))->toBe(1550000.0)
        ->and((float) $rcptRes->json('data.realized_fx_gain_loss'))->toBe(50000.0);

    $fxGainCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::FX_GAIN)->firstOrFail();
    $rcptJournal = JournalEntry::query()->with('lines')->where('source_id', $rcptId)->firstOrFail();
    $rcptCreditSum = round((float) $rcptJournal->lines->sum('credit'), 2);
    $rcptDebitSum = round((float) $rcptJournal->lines->sum('debit'), 2);
    $fxGainCredit = (float) ($rcptJournal->lines->firstWhere('coa_id', $fxGainCoa->id)?->credit ?? 0);
    expect($rcptDebitSum)->toBe($rcptCreditSum)
        ->and($rcptDebitSum)->toBe(1550000.0)
        ->and($fxGainCredit)->toBe(50000.0);

    // 3. Purchasing actor creates USD PO -> Supplier Bill (@ 15,000) & submits
    loginSubBatch3AActor($this, $env['purch_email']);

    $poRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/orders', [
            'branch_id' => $branchId,
            'supplier_id' => $supplier->id,
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['product_id' => $product->id, 'ordered_qty' => 1, 'unit_price' => 100, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    expect($poRes->json('data.currency_code'))->toBe('USD')
        ->and((float) $poRes->json('data.base_amount'))->toBe(1500000.0);

    $billRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/bills', [
            'branch_id' => $branchId,
            'supplier_id' => $supplier->id,
            'vendor_invoice_no' => 'VINV-USD-01',
            'due_date' => now('Asia/Jakarta')->addDays(30)->toDateString(),
            'currency_code' => 'USD',
            'exchange_rate' => 15000,
            'lines' => [
                ['description' => 'USD Supplier Service', 'qty' => 1, 'unit_price' => 100, 'tax_rate' => 0],
            ],
        ])
        ->assertStatus(201);
    $billId = (string) $billRes->json('data.id');
    expect($billRes->json('data.currency_code'))->toBe('USD')
        ->and((float) $billRes->json('data.base_amount'))->toBe(1500000.0);

    $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/purchasing/bills/{$billId}/submit")
        ->assertStatus(200);

    // Accountant #1 verifies USD Supplier Bill (AP accrual), Owner approves if routed to Approval Inbox, & Accountant #2 settles AP Payment @ 15,800 => Realized FX Loss = -80,000
    loginSubBatch3AActor($this, $env['acc_email']);

    $verifyRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson("https://app.japra.com/api/finance/ap/{$billId}/verify-3way")
        ->assertStatus(200);

    if ($verifyRes->json('approval_item_id')) {
        loginSubBatch3AActor($this, $env['bm_email']);
        $this->withHeaders(sb3aHeaders($branchId, true))
            ->postJson("https://app.japra.com/api/approvals/{$verifyRes->json('approval_item_id')}/approve", [
                'version' => 1,
                'decision_notes' => 'Approved for FX settlement test',
            ])
            ->assertStatus(200);
    }

    loginSubBatch3AActor($this, $env['acc2_email']);

    $payRes = $this->withHeaders(sb3aHeaders($branchId, true))
        ->postJson('https://app.japra.com/api/purchasing/payments', [
            'branch_id' => $branchId,
            'supplier_id' => $supplier->id,
            'cash_bank_account_id' => $usdBankId,
            'payment_type' => 'BILL_PAYMENT',
            'payment_date' => $today,
            'paid_amount' => 100,
            'currency_code' => 'USD',
            'exchange_rate' => 15800,
            'transfer_reference' => 'TT-USD-LOSS-01',
            'allocations' => [
                ['supplier_bill_id' => $billId, 'amount' => 100],
            ],
        ])
        ->assertStatus(201);
    $payId = (string) $payRes->json('data.id');
    expect((float) $payRes->json('data.base_amount'))->toBe(1580000.0)
        ->and((float) $payRes->json('data.realized_fx_gain_loss'))->toBe(-80000.0);

    $fxLossCoa = ChartOfAccount::query()->where('tenant_id', $tenantId)->where('code', SystemCoaCatalog::FX_LOSS)->firstOrFail();
    $payJournal = JournalEntry::query()->with('lines')->where('source_id', $payId)->firstOrFail();
    $payDebitSum = round((float) $payJournal->lines->sum('debit'), 2);
    $payCreditSum = round((float) $payJournal->lines->sum('credit'), 2);
    $fxLossDebit = (float) ($payJournal->lines->firstWhere('coa_id', $fxLossCoa->id)?->debit ?? 0);
    expect($payDebitSum)->toBe($payCreditSum)
        ->and($payDebitSum)->toBe(1580000.0)
        ->and($fxLossDebit)->toBe(80000.0);

    // USD Bank balance: opened 0 + 100 AR receipt - 100 AP payment = 0 USD
    $overview = $this->withHeaders(sb3aHeaders($branchId))
        ->getJson("https://app.japra.com/api/finance/cash-bank?branch_id={$branchId}")
        ->assertStatus(200);
    $usdAccount = collect($overview->json('accounts'))->firstWhere('id', $usdBankId);
    expect((float) ($usdAccount['balance'] ?? -1))->toBe(0.0);
});
