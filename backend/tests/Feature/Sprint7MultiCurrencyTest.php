<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function seedMultiCurrencyTenant(string $suffix, string $tier = 'BUSINESS', string $status = 'ACTIVE'): array
{
    $conn = DB::connection('pgsql_super_admin');

    $tenantId = Uuid::v7()->toRfc4122();
    $unitId = Uuid::v7()->toRfc4122();
    $branchAId = Uuid::v7()->toRfc4122();
    $branchBId = Uuid::v7()->toRfc4122();
    $userId = Uuid::v7()->toRfc4122();
    $roleId = Uuid::v7()->toRfc4122();

    $conn->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => "PT MultiCurrency {$suffix}",
        'display_name' => "MultiCurrency {$suffix}",
        'slug' => 'mc-' . strtolower($suffix) . '-' . substr($tenantId, 0, 8),
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => $tier,
        'status' => $status,
    ]);

    $conn->table('business_units')->insert([
        'id' => $unitId,
        'tenant_id' => $tenantId,
        'name' => 'Global Ops',
        'unit_type' => 'RETAIL',
    ]);

    $conn->table('branches')->insert([
        [
            'id' => $branchAId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $unitId,
            'code' => 'JKT' . strtoupper(substr($suffix, 0, 3)),
            'name' => 'Jakarta HQ',
            'status' => 'ACTIVE',
        ],
        [
            'id' => $branchBId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $unitId,
            'code' => 'SBY' . strtoupper(substr($suffix, 0, 3)),
            'name' => 'Surabaya Branch',
            'status' => 'ACTIVE',
        ],
    ]);

    $conn->table('users')->insert([
        'id' => $userId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchAId,
        'full_name' => "Finance Admin {$suffix}",
        'email' => 'mc-' . strtolower($suffix) . '-' . substr($tenantId, 0, 6) . '@japra.test',
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);

    $conn->table('roles')->insert([
        'id' => $roleId,
        'tenant_id' => $tenantId,
        'code' => 'TENANT_ADMIN',
        'name' => 'Tenant Admin',
        'is_built_in' => true,
        'base_built_in_code' => 'TENANT_ADMIN',
    ]);

    $conn->table('role_user')->insert([
        'tenant_id' => $tenantId,
        'role_id' => $roleId,
        'user_id' => $userId,
    ]);

    $user = User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('mc-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'user_id' => $userId,
        'token' => $token,
    ];
}

it('enforces MULTI_CURRENCY entitlement gating on BASIC active tenants until enabled', function (): void {
    $ctx = seedMultiCurrencyTenant('gate', 'BASIC', 'ACTIVE');

    $this->withToken($ctx['token'])
        ->getJson('/api/finance/multi-currency/overview')
        ->assertStatus(403)
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN')
        ->assertJsonPath('module', 'MULTI_CURRENCY');

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'module_code' => 'MULTI_CURRENCY',
        'is_enabled' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $this->withToken($ctx['token'])
        ->getJson('/api/finance/multi-currency/overview')
        ->assertOk()
        ->assertJsonPath('base_currency', 'IDR');
});

it('manages currencies, exchange rates, realized FX settlement journals, and unrealized FX revaluation journals', function (): void {
    $ctx = seedMultiCurrencyTenant('fxflow', 'BUSINESS', 'ACTIVE');

    // 1. Add USD currency & dated exchange rates
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/currencies', [
            'currency_code' => 'USD',
            'name' => 'US Dollar',
            'symbol' => '$',
            'decimal_places' => 2,
        ])
        ->assertCreated()
        ->assertJsonPath('currency_code', 'USD');

    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/exchange-rates', [
            'from_currency' => 'USD',
            'to_currency' => 'IDR',
            'rate' => 15500,
            'effective_date' => '2026-12-01',
            'source' => 'BI_JISDOR',
        ])
        ->assertCreated()
        ->assertJsonPath('rate', 15500);

    // 2. Book AR USD 1,000 @ 15,500 (auto-lookup rate) -> IDR 15,500,000
    $arTx = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/fx-transactions', [
            'branch_id' => $ctx['branch_a_id'],
            'direction' => 'AR',
            'reference_type' => 'SALES_INVOICE',
            'reference_code' => 'INV-USD-001',
            'counterparty_name' => 'Singapore Buyer Pte Ltd',
            'currency_code' => 'USD',
            'foreign_amount' => 1000,
            'booking_date' => '2026-12-01',
        ])
        ->assertCreated()
        ->assertJsonPath('booking_base_amount', 15500000)
        ->json();

    // 3. Settle AR @ 16,000 -> IDR 16,000,000 -> Realized FX Gain = +500,000
    $settled = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson("/api/finance/multi-currency/fx-transactions/{$arTx['id']}/settle", [
            'settlement_rate' => 16000,
            'settlement_date' => '2026-12-02',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'SETTLED')
        ->assertJsonPath('realized_gain_loss_idr', 500000)
        ->json();

    expect($settled['journal_entry_id'])->not->toBeNull();

    // Verify balanced journal lines include 4205 FX Gain credit = 500,000
    $lines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $settled['journal_entry_id'])
        ->select(['c.code', 'l.debit', 'l.credit'])
        ->get();

    $fxGainLine = $lines->firstWhere('code', SystemCoaCatalog::FX_GAIN);
    expect($fxGainLine)->not->toBeNull();
    expect((float) $fxGainLine->credit)->toBe(500000.0);
    expect(round((float) $lines->sum('debit'), 2))->toBe(round((float) $lines->sum('credit'), 2));

    // 4. Book open AP USD 500 @ 15,500 (7,750,000) and run period-end revaluation @ 16,100 (8,050,000) -> Unrealized FX Loss = -300,000
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/fx-transactions', [
            'branch_id' => $ctx['branch_a_id'],
            'direction' => 'AP',
            'reference_type' => 'SUPPLIER_BILL',
            'reference_code' => 'BILL-USD-001',
            'counterparty_name' => 'Global Raw Materials LLC',
            'currency_code' => 'USD',
            'foreign_amount' => 500,
            'booking_rate' => 15500,
            'booking_date' => '2026-12-01',
        ])
        ->assertCreated();

    $reval = $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/revaluations/run', [
            'branch_id' => $ctx['branch_a_id'],
            'currency_code' => 'USD',
            'as_of_date' => '2026-12-02',
            'closing_rate' => 16100,
        ])
        ->assertCreated()
        ->assertJsonPath('open_positions_count', 1)
        ->assertJsonPath('unrealized_gain_loss_idr', -300000)
        ->json();

    expect($reval['journal_entry_id'])->not->toBeNull();

    $revalLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $reval['journal_entry_id'])
        ->select(['c.code', 'l.debit', 'l.credit'])
        ->get();

    $fxLossLine = $revalLines->firstWhere('code', SystemCoaCatalog::FX_LOSS);
    expect($fxLossLine)->not->toBeNull();
    expect((float) $fxLossLine->debit)->toBe(300000.0);
});

it('produces inter-branch consolidation with 1190/2190 elimination and USD presentation translation', function (): void {
    $ctx = seedMultiCurrencyTenant('consol', 'ENTERPRISE', 'ACTIVE');

    // Seed USD rate = 16,000 IDR
    $this->withToken($ctx['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/exchange-rates', [
            'from_currency' => 'USD',
            'to_currency' => 'IDR',
            'rate' => 16000,
            'effective_date' => '2026-12-02',
        ])
        ->assertCreated();

    // Post journals across Branch A & Branch B including interbranch 1190/2190 clearing
    DB::transaction(function () use ($ctx): void {
        DB::statement("SELECT set_config('app.current_tenant_id', ?, true)", [$ctx['tenant_id']]);
        $ledger = app(LedgerPostingService::class);

        // Branch A: Cash 16,000,000 / Sales Revenue 16,000,000
        $ledger->post($ctx['tenant_id'], $ctx['branch_a_id'], $ctx['user_id'], 'MANUAL', null, 'Branch A Revenue', [
            ['coa_code' => SystemCoaCatalog::CASH, 'debit' => 16000000],
            ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => 16000000],
        ]);
        // Branch A -> Branch B interbranch transfer (1190 Due From)
        $ledger->post($ctx['tenant_id'], $ctx['branch_a_id'], $ctx['user_id'], 'MANUAL', null, 'Interbranch Advance Out', [
            ['coa_code' => SystemCoaCatalog::INTERBRANCH_DUE_FROM, 'debit' => 8000000],
            ['coa_code' => SystemCoaCatalog::CASH, 'credit' => 8000000],
        ]);
        // Branch B receives interbranch transfer (2190 Due To) + earns 32,000,000 Revenue
        $ledger->post($ctx['tenant_id'], $ctx['branch_b_id'], $ctx['user_id'], 'MANUAL', null, 'Interbranch Advance In', [
            ['coa_code' => SystemCoaCatalog::CASH, 'debit' => 8000000],
            ['coa_code' => SystemCoaCatalog::INTERBRANCH_DUE_TO, 'credit' => 8000000],
        ]);
        $ledger->post($ctx['tenant_id'], $ctx['branch_b_id'], $ctx['user_id'], 'MANUAL', null, 'Branch B Revenue', [
            ['coa_code' => SystemCoaCatalog::CASH, 'debit' => 32000000],
            ['coa_code' => SystemCoaCatalog::SALES_REVENUE, 'credit' => 32000000],
        ]);
    });

    // Request consolidation in USD (48,000,000 IDR / 16,000 = 3,000 USD)
    $res = $this->withToken($ctx['token'])
        ->getJson('/api/finance/multi-currency/consolidation?currency=USD')
        ->assertOk()
        ->assertJsonPath('presentation_currency', 'USD')
        ->assertJsonPath('elimination_applied', true)
        ->assertJsonPath('branch_count', 2)
        ->assertJsonPath('consolidated_summary.total_revenue', 3000)
        ->assertJsonPath('consolidated_summary.trial_balance_is_balanced', true)
        ->json();

    expect($res['eliminated_interbranch_accounts'])->toHaveCount(2);
    expect($res['branches'])->toHaveCount(2);
});

it('enforces strict FORCE RLS tenant isolation on multi-currency tables', function (): void {
    $tenantA = seedMultiCurrencyTenant('rlsA', 'BUSINESS', 'ACTIVE');
    $tenantB = seedMultiCurrencyTenant('rlsB', 'BUSINESS', 'ACTIVE');

    $this->withToken($tenantA['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/currencies', [
            'currency_code' => 'SGD',
            'name' => 'Singapore Dollar',
            'symbol' => 'S$',
        ])
        ->assertCreated();

    $this->withToken($tenantA['token'])
        ->withHeader('Idempotency-Key', Uuid::v7()->toRfc4122())
        ->postJson('/api/finance/multi-currency/exchange-rates', [
            'from_currency' => 'SGD',
            'to_currency' => 'IDR',
            'rate' => 11800,
            'effective_date' => '2026-12-02',
        ])
        ->assertCreated();

    $bRates = $this->withToken($tenantB['token'])
        ->getJson('/api/finance/multi-currency/exchange-rates')
        ->assertOk()
        ->json('data');

    expect($bRates)->toBeEmpty();
});
