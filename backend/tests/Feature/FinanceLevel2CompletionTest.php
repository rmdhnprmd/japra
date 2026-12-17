<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Carbon;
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
 * Bootstraps an active single-tenant workspace with 2 branches and returns Tenant, Branches, TA User.
 *
 * @return array{tenant: Tenant, branch_a: Branch, branch_b: Branch, ta: User}
 */
function bootstrapLevel2FinanceTenant(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Level2 Finance TA',
            'email' => 'level2.finance.ta@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Level2 Finance',
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = 'l2f-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Level2 Finance',
            'display_name' => 'Level2 Finance',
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
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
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

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();
    $branchAId = (string) $step3->json('branch.id');

    $accEmail = 'level2.finance.acc@example.test';
    $accRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Accountant JKT',
            'credential_method' => 'EMAIL',
            'email' => $accEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['ACCOUNTANT']],
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(201);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    return [
        'tenant' => Tenant::query()->findOrFail($tenantId),
        'branch_a' => Branch::query()->findOrFail($branchAId),
        'branch_b' => Branch::query()->findOrFail((string) $branchBRes->json('branch.id')),
        'ta' => User::query()->findOrFail($taUserId),
        'acc_email' => $accEmail,
        'acc_id' => (string) $accRes->json('member.id'),
    ];
}

test('L2-01: Account Ledger computes Opening Balance and chronological Running Balance for Debit and Credit accounts', function (): void {
    $env = bootstrapLevel2FinanceTenant($this);
    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);

    $coa1101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::CASH)->firstOrFail();
    $coa4101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::SALES_REVENUE)->firstOrFail();
    $coa6102 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::OPERATING_EXPENSE)->firstOrFail();

    DB::transaction(static function () use ($ledger, $env, $coa1101, $coa4101, $coa6102): void {
        // Prior period cash revenue: 500,000 (before date_from)
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'SALES_INVOICE',
            sourceId: null,
            description: 'Nov Cash Sale',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 500000, 'credit' => 0],
                ['coa_id' => $coa4101->id, 'debit' => 0, 'credit' => 500000],
            ],
            postingDate: Carbon::parse('2026-11-20'),
        );

        // Dec Branch A cash inflow +300,000, outflow -120,000
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'SALES_INVOICE',
            sourceId: null,
            description: 'Dec Cash Sale A',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 300000, 'credit' => 0],
                ['coa_id' => $coa4101->id, 'debit' => 0, 'credit' => 300000],
            ],
            postingDate: Carbon::parse('2026-12-03'),
        );

        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'MANUAL',
            sourceId: null,
            description: 'Dec Petty Cash Expense',
            lines: [
                ['coa_id' => $coa6102->id, 'debit' => 120000, 'credit' => 0],
                ['coa_id' => $coa1101->id, 'debit' => 0, 'credit' => 120000],
            ],
            postingDate: Carbon::parse('2026-12-10'),
        );

        // Dec Branch B cash inflow +200,000 (consolidated check)
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_b']->id,
            actorId: $env['ta']->id,
            sourceType: 'SALES_INVOICE',
            sourceId: null,
            description: 'Dec Cash Sale B',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 200000, 'credit' => 0],
                ['coa_id' => $coa4101->id, 'debit' => 0, 'credit' => 200000],
            ],
            postingDate: Carbon::parse('2026-12-12'),
        );
    });

    // Branch A Cash (1101, DEBIT normal) for 2026-12-01..2026-12-31
    $cashRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/account-ledger?coa_id={$coa1101->id}&branch_id={$env['branch_a']->id}&date_from=2026-12-01&date_to=2026-12-31")
        ->assertStatus(200)
        ->assertJsonPath('account.normal_side', 'DEBIT')
        ->assertJsonPath('summary.opening_balance', 500000)
        ->assertJsonPath('summary.period_debit', 300000)
        ->assertJsonPath('summary.period_credit', 120000)
        ->assertJsonPath('summary.closing_balance', 680000)
        ->assertJsonPath('summary.entry_count', 2);

    $entries = $cashRes->json('entries');
    expect((float) $entries[0]['running_balance'])->toBe(800000.0)
        ->and((float) $entries[1]['running_balance'])->toBe(680000.0);

    // Consolidated Revenue (4101, CREDIT normal)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/account-ledger?coa_id={$coa4101->id}&date_from=2026-12-01&date_to=2026-12-31")
        ->assertStatus(200)
        ->assertJsonPath('view_scope', 'CONSOLIDATED')
        ->assertJsonPath('account.normal_side', 'CREDIT')
        ->assertJsonPath('summary.opening_balance', 500000)
        ->assertJsonPath('summary.period_credit', 500000)
        ->assertJsonPath('summary.closing_balance', 1000000);

    // CSV & PDF endpoints return 200 with right content types
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/finance/reports/account-ledger/csv?coa_id={$coa1101->id}&date_from=2026-12-01&date_to=2026-12-31")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');

    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/finance/reports/account-ledger/pdf?coa_id={$coa1101->id}&date_from=2026-12-01&date_to=2026-12-31")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');
    expect($pdfRes->getContent())->toStartWith('%PDF-');
});

test('L2-02: AR Aging and AP Aging classify 5 buckets accurately across open receivables and payables', function (): void {
    $env = bootstrapLevel2FinanceTenant($this);
    $cutoff = '2026-12-15';

    $customerA = Customer::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant']->id,
        'code' => 'CUST-A',
        'name' => 'PT Pelanggan A',
        'phone_number' => '081111111',
        'payment_terms_days' => 30,
    ]);
    $supplierA = Supplier::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant']->id,
        'code' => 'SUPP-A',
        'name' => 'PT Pemasok A',
        'phone_number' => '082222222',
        'payment_terms_days' => 30,
    ]);

    // Invoices across all 5 buckets + 1 settled/voided excluded
    $arRows = [
        ['INV-CUR', 'ISSUED', 100000, 0, 0, '2026-12-20'],        // Current: 100k
        ['INV-15D', 'PARTIALLY_PAID', 200000, 50000, 0, '2026-11-30'], // 15d overdue -> 150k
        ['INV-45D', 'ISSUED', 300000, 0, 50000, '2026-10-31'],    // 45d overdue -> 250k (credited)
        ['INV-75D', 'ISSUED', 400000, 0, 0, '2026-10-01'],        // 75d overdue -> 400k
        ['INV-120D', 'ISSUED', 500000, 0, 0, '2026-08-17'],       // 120d overdue -> 500k
        ['INV-PAID', 'PAID', 999000, 999000, 0, '2026-08-01'],    // Excluded (PAID)
        ['INV-VOID', 'VOIDED', 888000, 0, 0, '2026-08-01'],       // Excluded (VOIDED)
    ];

    foreach ($arRows as [$num, $status, $total, $paid, $credited, $due]) {
        SalesInvoice::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $env['tenant']->id,
            'branch_id' => $env['branch_a']->id,
            'customer_id' => $customerA->id,
            'invoice_number' => $num,
            'status' => $status,
            'total_amount' => number_format($total, 4, '.', ''),
            'paid_amount' => number_format($paid, 4, '.', ''),
            'credited_amount' => number_format($credited, 4, '.', ''),
            'due_date' => $due,
            'created_by' => $env['ta']->id,
        ]);
    }

    $arRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/ar-aging?branch_id={$env['branch_a']->id}&as_of_date={$cutoff}")
        ->assertStatus(200)
        ->assertJsonPath('summary.current', 100000)
        ->assertJsonPath('summary.days_1_30', 150000)
        ->assertJsonPath('summary.days_31_60', 250000)
        ->assertJsonPath('summary.days_61_90', 400000)
        ->assertJsonPath('summary.days_over_90', 500000)
        ->assertJsonPath('summary.total_outstanding', 1400000)
        ->assertJsonPath('summary.document_count', 5);

    expect((float) $arRes->json('summary.total_overdue'))->toBe(1300000.0);

    // Supplier Bills across buckets
    $apRows = [
        ['BILL-CUR', 'APPROVED', 200000, 0, 0, '2026-12-25'],     // Current: 200k
        ['BILL-20D', 'PARTIALLY_PAID', 350000, 100000, 50000, '2026-11-25'], // 20d -> 200k
        ['BILL-95D', 'VERIFIED', 450000, 0, 0, '2026-09-11'],     // 95d -> 450k
        ['BILL-DRAFT', 'DRAFT', 777000, 0, 0, '2026-08-01'],      // Excluded (DRAFT)
    ];

    foreach ($apRows as [$num, $status, $total, $paid, $debited, $due]) {
        SupplierBill::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $env['tenant']->id,
            'branch_id' => $env['branch_a']->id,
            'supplier_id' => $supplierA->id,
            'bill_number' => $num,
            'status' => $status,
            'total_amount' => number_format($total, 4, '.', ''),
            'paid_amount' => number_format($paid, 4, '.', ''),
            'debited_amount' => number_format($debited, 4, '.', ''),
            'due_date' => $due,
            'created_by' => $env['ta']->id,
        ]);
    }

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/ap-aging?branch_id={$env['branch_a']->id}&as_of_date={$cutoff}")
        ->assertStatus(200)
        ->assertJsonPath('summary.current', 200000)
        ->assertJsonPath('summary.days_1_30', 200000)
        ->assertJsonPath('summary.days_over_90', 450000)
        ->assertJsonPath('summary.total_outstanding', 850000)
        ->assertJsonPath('summary.document_count', 3);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/finance/reports/ar-aging/csv?as_of_date={$cutoff}")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');

    $apPdf = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/finance/reports/ap-aging/pdf?as_of_date={$cutoff}")
        ->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');
    expect($apPdf->getContent())->toStartWith('%PDF-');
});

test('L2-03: Fiscal Year-End Closing transfers net profit to Retained Earnings 3201, preserves historical P&L, and supports safe reversal', function (): void {
    $env = bootstrapLevel2FinanceTenant($this);
    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);

    $coa1101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::CASH)->firstOrFail();
    $coa4101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::SALES_REVENUE)->firstOrFail();
    $coa5101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::COGS)->firstOrFail();
    $coa6102 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', SystemCoaCatalog::OPERATING_EXPENSE)->firstOrFail();

    DB::transaction(static function () use ($ledger, $env, $coa1101, $coa4101, $coa5101, $coa6102): void {
        // FY 2025: Revenue 1,000,000 | COGS 300,000 | OpEx 100,000 => Net Income 600,000
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'SALES_INVOICE',
            sourceId: null,
            description: '2025 Revenue',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 1000000, 'credit' => 0],
                ['coa_id' => $coa4101->id, 'debit' => 0, 'credit' => 1000000],
            ],
            postingDate: Carbon::parse('2025-07-15'),
        );

        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'COGS',
            sourceId: null,
            description: '2025 COGS & OpEx',
            lines: [
                ['coa_id' => $coa5101->id, 'debit' => 300000, 'credit' => 0],
                ['coa_id' => $coa6102->id, 'debit' => 100000, 'credit' => 0],
                ['coa_id' => $coa1101->id, 'debit' => 0, 'credit' => 400000],
            ],
            postingDate: Carbon::parse('2025-10-20'),
        );

        // FY 2026: New Revenue 250,000
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'SALES_INVOICE',
            sourceId: null,
            description: '2026 Revenue',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 250000, 'credit' => 0],
                ['coa_id' => $coa4101->id, 'debit' => 0, 'credit' => 250000],
            ],
            postingDate: Carbon::parse('2026-03-10'),
        );
    });

    // 1. Preview FY 2025 closing
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/year-end-closings/preview?branch_id={$env['branch_a']->id}&fiscal_year=2025")
        ->assertStatus(200)
        ->assertJsonPath('data.can_close', true)
        ->assertJsonPath('data.summary.total_revenue', 1000000)
        ->assertJsonPath('data.summary.total_cogs', 300000)
        ->assertJsonPath('data.summary.total_expenses', 100000)
        ->assertJsonPath('data.summary.net_income', 600000)
        ->assertJsonPath('data.retained_earnings_account.code', '3201');

    // 2. STRICT ACTIVE TA must be blocked from direct operational Year-End Closing mutation (403)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson('https://app.japra.com/api/finance/year-end-closings', [
            'branch_id' => $env['branch_a']->id,
            'fiscal_year' => 2025,
            'notes' => 'Should be blocked for STRICT TA',
        ])
        ->assertStatus(403);

    // Switch session to Branch Accountant to execute and reverse Year-End Closing
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $env['acc_email'],
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(200);

    $closeRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $env['branch_a']->id,
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson('https://app.japra.com/api/finance/year-end-closings', [
            'branch_id' => $env['branch_a']->id,
            'fiscal_year' => 2025,
            'notes' => 'Close FY 2025 books',
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.status', 'CLOSED')
        ->assertJsonPath('data.retained_earnings_code', '3201')
        ->assertJsonPath('data.net_income', 600000);

    $closingId = (string) $closeRes->json('data.id');
    $closingJournalId = (string) $closeRes->json('data.closing_journal_entry_id');

    // Duplicate closing must fail 422
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $env['branch_a']->id,
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson('https://app.japra.com/api/finance/year-end-closings', [
            'branch_id' => $env['branch_a']->id,
            'fiscal_year' => 2025,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'FISCAL_YEAR_ALREADY_CLOSED');

    // 3. Historical P&L for FY 2025 MUST still report 600,000 net profit (not wiped by YEAR_END_CLOSING)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/profit-loss?branch_id={$env['branch_a']->id}&date_from=2025-01-01&date_to=2025-12-31")
        ->assertStatus(200)
        ->assertJsonPath('summary.total_revenue', 1000000)
        ->assertJsonPath('summary.net_profit', 600000);

    // 4. Balance Sheet as of 2025-12-31 has 3201 == 600,000, current_period_net_profit == 0, balanced
    $bs2025 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/balance-sheet?branch_id={$env['branch_a']->id}&as_of_date=2025-12-31")
        ->assertStatus(200)
        ->assertJsonPath('summary.is_balanced', true)
        ->assertJsonPath('summary.current_period_net_profit', 0);

    $re2025 = collect($bs2025->json('sections.equity'))->firstWhere('code', '3201');
    expect($re2025)->not->toBeNull()
        ->and((float) $re2025['balance'])->toBe(600000.0);

    // 5. Balance Sheet as of 2026-06-30 shows 3201 == 600,000 and current_period_net_profit == 250,000 (2026 only!)
    $bs2026 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/balance-sheet?branch_id={$env['branch_a']->id}&as_of_date=2026-06-30")
        ->assertStatus(200)
        ->assertJsonPath('summary.is_balanced', true)
        ->assertJsonPath('summary.current_period_net_profit', 250000);

    $re2026 = collect($bs2026->json('sections.equity'))->firstWhere('code', '3201');
    expect((float) $re2026['balance'])->toBe(600000.0);

    // 6. Direct journal reversal on YEAR_END_CLOSING must be blocked
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $env['branch_a']->id,
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson("https://app.japra.com/api/finance/journals/{$closingJournalId}/reverse", [
            'reason' => 'Attempt bypass',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'USE_YEAR_END_CLOSING_REVERSE');

    // 7. Reverse via Year-End Closing workflow and verify re-close works cleanly
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $env['branch_a']->id,
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson("https://app.japra.com/api/finance/year-end-closings/{$closingId}/reverse", [
            'reason' => 'Audit adjustment needed for 2025',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'REVERSED');

    // After reversal, FY 2025 P&L still reports 600,000 and can_close is true again
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/reports/profit-loss?branch_id={$env['branch_a']->id}&date_from=2025-01-01&date_to=2025-12-31")
        ->assertStatus(200)
        ->assertJsonPath('summary.net_profit', 600000);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $env['branch_a']->id,
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])
        ->postJson('https://app.japra.com/api/finance/year-end-closings', [
            'branch_id' => $env['branch_a']->id,
            'fiscal_year' => 2025,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.status', 'CLOSED');
});
