<?php

declare(strict_types=1);

use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\FinancialReportService;
use App\Services\Accounting\LedgerPostingService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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
function bootstrapReportRegressionTenant(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Report Audit TA',
            'email' => 'report.audit.ta@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Report Audit',
        ])
        ->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = 'rpt-'.substr($tenantId, 0, 6);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Report Audit',
            'display_name' => 'Report Audit',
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

    // Trigger default COA bootstrap for the tenant
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);

    return [
        'tenant' => Tenant::query()->findOrFail($tenantId),
        'branch_a' => Branch::query()->findOrFail((string) $step3->json('branch.id')),
        'branch_b' => Branch::query()->findOrFail((string) $branchBRes->json('branch.id')),
        'ta' => User::query()->findOrFail($taUserId),
    ];
}

test('B-06: consolidated Trial Balance and Balance Sheet retain uneliminated interbranch in-transit delta and stay balanced', function (): void {
    $env = bootstrapReportRegressionTenant($this);
    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);

    $coa1101 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', '1101')->firstOrFail();
    $coa1190 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', '1190')->firstOrFail();
    $coa2190 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', '2190')->firstOrFail();
    $coa3999 = ChartOfAccount::query()->where('tenant_id', $env['tenant']->id)->where('code', '3999')->firstOrFail();

    DB::transaction(static function () use ($ledger, $env, $coa1101, $coa1190, $coa2190, $coa3999): void {
        // Seed opening cash on Branch A
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'OPENING_BALANCE',
            sourceId: null,
            description: 'Opening Cash JKT',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 1000000, 'credit' => 0, 'memo' => 'Cash'],
                ['coa_id' => $coa3999->id, 'debit' => 0, 'credit' => 1000000, 'memo' => 'Equity'],
            ],
        );

        // Interbranch in-transit imbalance: Branch A posts 1190 DR 469,847; Branch B only received 2190 CR 212,800 (net DR 257,047 in transit)
        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_a']->id,
            actorId: $env['ta']->id,
            sourceType: 'INTERBRANCH_TRANSFER',
            sourceId: null,
            description: 'Dispatch stock to BDG-02',
            lines: [
                ['coa_id' => $coa1190->id, 'debit' => 469847, 'credit' => 0, 'memo' => 'Due from BDG'],
                ['coa_id' => $coa1101->id, 'debit' => 0, 'credit' => 469847, 'memo' => 'Inventory/Cash out'],
            ],
        );

        $ledger->post(
            tenantId: $env['tenant']->id,
            branchId: $env['branch_b']->id,
            actorId: $env['ta']->id,
            sourceType: 'INTERBRANCH_TRANSFER',
            sourceId: null,
            description: 'Partial receipt from JKT-01',
            lines: [
                ['coa_id' => $coa1101->id, 'debit' => 212800, 'credit' => 0, 'memo' => 'Partial receipt'],
                ['coa_id' => $coa2190->id, 'debit' => 0, 'credit' => 212800, 'memo' => 'Due to JKT'],
            ],
        );
    });

    // Consolidated Trial Balance must stay balanced and show IB-TRANSIT asset row for net 257,047
    $tb = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/trial-balance')
        ->assertStatus(200)
        ->assertJsonPath('elimination_applied', true)
        ->assertJsonPath('totals.is_balanced', true);

    expect($tb->json('totals.debit'))->toEqual($tb->json('totals.credit'));
    expect(collect($tb->json('eliminated_interbranch_accounts'))->pluck('code')->sort()->values()->all())
        ->toBe(['1190', '2190']);

    $transitTbRow = collect($tb->json('rows'))->firstWhere('code', 'IB-TRANSIT');
    expect($transitTbRow)->not->toBeNull();
    expect((float) $transitTbRow['debit'])->toBe(257047.0);
    expect((float) $transitTbRow['credit'])->toBe(0.0);
    expect($transitTbRow['account_type'])->toBe('ASSET');

    // Consolidated Balance Sheet must stay balanced and include IB-TRANSIT under assets
    $bs = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/balance-sheet')
        ->assertStatus(200)
        ->assertJsonPath('elimination_applied', true)
        ->assertJsonPath('summary.is_balanced', true);

    expect($bs->json('summary.total_assets'))->toEqual($bs->json('summary.total_liabilities_and_equity'));
    $transitBsRow = collect($bs->json('sections.assets'))->firstWhere('code', 'IB-TRANSIT');
    expect($transitBsRow)->not->toBeNull();
    expect((float) $transitBsRow['balance'])->toBe(257047.0);
});

test('O-01: report and journal endpoints validate Y-m-d date params and balanceSheet runs a single GL aggregation query', function (): void {
    $env = bootstrapReportRegressionTenant($this);

    // Malformed dates must return 422 instead of PostgreSQL 500
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/trial-balance?date_from=not-a-date')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['date_from']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/profit-loss?date_from=2026-11-30&date_to=2026-11-01')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['date_to']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/balance-sheet?as_of_date=2026-13-45')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['as_of_date']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/journals?date_to=bad-date')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['date_to']);

    // Valid date_to alone (without date_from) must succeed with 200
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/reports/trial-balance?date_to=2026-12-31')
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/journals?date_to=2026-12-31')
        ->assertStatus(200);

    // Verify FinancialReportService::balanceSheet executes only 1 GL aggregation query
    /** @var FinancialReportService $service */
    $service = app(FinancialReportService::class);
    DB::flushQueryLog();
    DB::enableQueryLog();
    $service->balanceSheet($env['tenant']->id, null, null);
    $queries = DB::getQueryLog();
    DB::disableQueryLog();

    $glAggQueries = array_filter(
        $queries,
        static fn (array $q): bool => str_contains((string) ($q['query'] ?? ''), 'journal_entry_lines'),
    );
    expect(count($glAggQueries))->toBe(1);
});
