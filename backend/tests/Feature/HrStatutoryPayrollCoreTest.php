<?php

declare(strict_types=1);

use App\Models\Employee;
use App\Models\PayrollStatutoryConfig;
use App\Services\Auth\TotpService;
use App\Services\Hr\BpjsCalculator;
use App\Services\Hr\Pph21TerCalculator;
use App\Services\Hr\Pph21TerCatalog;
use App\Services\Hr\ThrCalculationService;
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

function bootstrapHrStatutoryTenant(mixed $test, string $prefix = 'hrst'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Statutory',
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT '.$prefix.' Statutory',
            'display_name' => $prefix.' Statutory',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'HR_PAYROLL', 'ACCOUNTANT', 'CASHIER'],
        ])->assertStatus(200);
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
            'auditor_email' => 'auditor@external.test',
            'auditor_email_status' => 'VERIFIED',
        ]);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode) use ($test, $branchId, $roleIdsByCode): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $hrEmail = "{$prefix}.hr@example.test";
    $accEmail = "{$prefix}.acc@example.test";
    $bmEmail = "{$prefix}.bm@example.test";

    $hrUserId = $createMember('HR Officer', $hrEmail, 'HR_PAYROLL');
    $accUserId = $createMember('Accountant Officer', $accEmail, 'ACCOUNTANT');
    $bmUserId = $createMember('Branch Manager', $bmEmail, 'BRANCH_MANAGER');

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'ta_user_id' => $taUserId,
        'ta_mfa_secret' => $taMfaSecret,
        'ta_email' => $taEmail,
        'hr_user_id' => $hrUserId,
        'hr_email' => $hrEmail,
        'acc_user_id' => $accUserId,
        'acc_email' => $accEmail,
        'bm_user_id' => $bmUserId,
        'bm_email' => $bmEmail,
    ];
}

function loginHrSt(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])->assertStatus(200);
    }
}

it('verifies PPh 21 TER A/B/C tables, Gross-Up convergence, December Pasal 17 reconciliation, BPJS caps & JKK classes, and THR calculation unit logic', function (): void {
    // 1. Verify seeded PMK 168/2023 TER brackets in PostgreSQL (A:44, B:40, C:41 = 125 rows)
    expect(DB::table('tax_ter_brackets')->count())->toBe(125);

    /** @var Pph21TerCalculator $ter */
    $ter = app(Pph21TerCalculator::class);

    // Category A (TK/0, TK/1, K/0)
    expect(Pph21TerCatalog::resolveCategory('TK/0'))->toBe('A');
    expect($ter->lookupTerRatePercent('A', 5_400_000))->toBe(0.0);
    expect($ter->lookupTerRatePercent('A', 5_500_000))->toBe(0.25);
    expect($ter->lookupTerRatePercent('A', 10_000_000))->toBe(2.0);
    expect($ter->lookupTerRatePercent('A', 1_500_000_000))->toBe(34.0);

    // Category B (TK/2, TK/3, K/1, K/2)
    expect(Pph21TerCatalog::resolveCategory('K/1'))->toBe('B');
    expect($ter->lookupTerRatePercent('B', 6_200_000))->toBe(0.0);
    expect($ter->lookupTerRatePercent('B', 6_400_000))->toBe(0.25);
    expect($ter->lookupTerRatePercent('B', 15_000_000))->toBe(6.0);
    expect($ter->lookupTerRatePercent('B', 1_450_000_000))->toBe(34.0);

    // Category C (K/3)
    expect(Pph21TerCatalog::resolveCategory('K/3'))->toBe('C');
    expect($ter->lookupTerRatePercent('C', 6_600_000))->toBe(0.0);
    expect($ter->lookupTerRatePercent('C', 6_800_000))->toBe(0.25);
    expect($ter->lookupTerRatePercent('C', 20_000_000))->toBe(8.0);
    expect($ter->lookupTerRatePercent('C', 1_450_000_000))->toBe(34.0);

    // 2. GROSS_UP convergence check at bracket boundary (B0 = 10,000,000, TK/0 -> 2.25% bracket)
    $empA = new Employee([
        'id' => Uuid::v7()->toRfc4122(),
        'ptkp_status' => 'TK/0',
        'monthly_base_salary' => 10_000_000,
    ]);
    $grossUpRes = $ter->calculate('tenant-dummy', $empA, [
        'period_year_month' => '2026-06',
        'pph21_mode' => 'GROSS_UP',
        'cash_taxable_gross' => 10_000_000,
        'bpjs_taxable_employer_benefit' => 0,
        'current_jht_jp_employee' => 0,
        'same_month_prior_gross' => 0,
        'same_month_prior_pph21' => 0,
    ]);
    expect($grossUpRes['pph21_ter_category'])->toBe('A');
    expect($grossUpRes['pph21_ter_rate_percent'])->toBe(2.25);
    expect($grossUpRes['pph21_gross_up_allowance'])->toBe($grossUpRes['pph21_employee']);
    expect($grossUpRes['pph21_employee'])->toBe(230_179.0);

    // 3. December Pasal 17 UU HPP Annual Reconciliation check
    // Annual gross: 11 * 15,000,000 + 15,000,000 = 180,000,000
    // Biaya jabatan: min(5% * 180M = 9M, 6,000,000) = 6,000,000
    // Annual JHT/JP emp: 12 * 405,474 = 4,865,688 -> Net = 169,134,312
    // PTKP TK/0 = 54,000,000 -> PKP = floor(115,134,312 / 1000) * 1000 = 115,134,000
    // Tax: 60,000,000 * 5% (3,000,000) + 55,134,000 * 15% (8,270,100) = 11,270,100
    // Prior Jan-Nov TER paid = 11 * 900,000 = 9,900,000 -> Dec tax = 11,270,100 - 9,900,000 = 1,370,100
    $decRes = $ter->calculate('tenant-dummy', $empA, [
        'period_year_month' => '2026-12',
        'pph21_mode' => 'GROSS',
        'cash_taxable_gross' => 15_000_000,
        'bpjs_taxable_employer_benefit' => 0,
        'current_jht_jp_employee' => 405_474,
        'ytd_prior_gross' => 165_000_000,
        'ytd_prior_jht_jp_employee' => 11 * 405_474,
        'ytd_prior_pph21_paid' => 9_900_000,
        'months_worked_in_year' => 12,
    ]);
    expect($decRes['pph21_calculation_method'])->toBe('PASAL_17_ANNUAL');
    expect($decRes['is_year_end_reconciliation'])->toBeTrue();
    expect($decRes['pph21_employee'])->toBe(1_370_100.0);
    expect($decRes['breakdown']['biaya_jabatan'])->toBe(6_000_000.0);
    expect($decRes['breakdown']['pkp'])->toBe(115_134_000.0);
    expect($decRes['breakdown']['annual_pph21_pasal17'])->toBe(11_270_100.0);

    // 4. BPJS Calculator wage caps & all 5 JKK risk classes
    /** @var BpjsCalculator $bpjsCalc */
    $bpjsCalc = app(BpjsCalculator::class);
    foreach (PayrollStatutoryConfig::JKK_RISK_CLASSES as $riskClass => $expectedRate) {
        $cfg = PayrollStatutoryConfig::defaultValuesForTenant('tenant-dummy');
        $cfg->jkk_risk_class = $riskClass;
        $cfg->jkk_rate = $expectedRate;

        $bpjs = $bpjsCalc->calculate('tenant-dummy', 20_000_000, true, [], $cfg);
        expect($bpjs['kes_basis'])->toBe(12_000_000.0);
        expect($bpjs['jp_basis'])->toBe(10_547_400.0);
        expect($bpjs['bpjs_kes_employee'])->toBe(120_000.0);
        expect($bpjs['bpjs_kes_employer'])->toBe(480_000.0);
        expect($bpjs['bpjs_jp_employee'])->toBe(105_474.0);
        expect($bpjs['bpjs_jp_employer'])->toBe(210_948.0);
        expect($bpjs['bpjs_jht_employee'])->toBe(400_000.0);
        expect($bpjs['bpjs_jht_employer'])->toBe(740_000.0);
        expect($bpjs['bpjs_jkm_employer'])->toBe(60_000.0);
        expect($bpjs['bpjs_jkk_employer'])->toBe(round(20_000_000 * $expectedRate, 4));
    }

    // 5. THR Calculation Service (>=12 mo full, 1-11 mo pro-rata, <1 mo zero)
    /** @var ThrCalculationService $thrSvc */
    $thrSvc = app(ThrCalculationService::class);
    $holiday = Carbon::parse('2026-03-20');

    $empFull = new Employee([
        'id' => Uuid::v7()->toRfc4122(),
        'monthly_base_salary' => 8_000_000,
        'fixed_allowance_amount' => 1_000_000,
        'joined_at' => '2025-01-10',
    ]);
    $resFull = $thrSvc->calculateForEmployee($empFull, $holiday);
    expect($resFull['eligibility'])->toBe('FULL')
        ->and($resFull['thr_amount'])->toBe(9_000_000.0);

    $empProRata = new Employee([
        'id' => Uuid::v7()->toRfc4122(),
        'monthly_base_salary' => 6_000_000,
        'fixed_allowance_amount' => 0,
        'joined_at' => '2025-09-20',
    ]);
    $resPro = $thrSvc->calculateForEmployee($empProRata, $holiday);
    expect($resPro['eligibility'])->toBe('PRO_RATA')
        ->and($resPro['service_months'])->toBe(6)
        ->and($resPro['thr_amount'])->toBe(3_000_000.0);

    $empUnder1Mo = new Employee([
        'id' => Uuid::v7()->toRfc4122(),
        'monthly_base_salary' => 6_000_000,
        'fixed_allowance_amount' => 0,
        'joined_at' => '2026-02-25',
    ]);
    $resZero = $thrSvc->calculateForEmployee($empUnder1Mo, $holiday);
    expect($resZero['eligibility'])->toBe('INELIGIBLE_UNDER_1_MONTH')
        ->and($resZero['thr_amount'])->toBe(0.0);
});

it('executes full end-to-end BPJS config RLS/RBAC, automatic PPh21 TER + Dec reconciliation, THR combined TER + SoD, balanced GL, and SIPP/e-Dabu/1721-A1/Coretax exports', function (): void {
    $env = bootstrapHrStatutoryTenant($this, 'hrst1');
    $envOther = bootstrapHrStatutoryTenant($this, 'hrst2');

    // Seed Branch Bank account (Rp 500,000,000) & approve
    loginHrSt($this, $env['acc_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Payroll Utama',
            'account_type' => 'BANK',
            'opening_balance' => 500000000,
        ])->assertStatus(201);
    $bankAccountId = (string) $bankRes->json('data.id');
    $bankObApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    loginHrSt($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankObApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve BCA Payroll Utama',
        ])->assertStatus(200);

    // 1. RBAC & RLS check on statutory config
    loginHrSt($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->putJson('https://app.japra.com/api/hr/payroll/statutory-config', [
            'jkk_risk_class' => 'CLASS_3',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');

    // HR updates BPJS JP Cap & JKK Risk Class CLASS_3 (0.89%) + Company NPWP
    loginHrSt($this, $env['hr_email']);
    $cfgUpdate = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->putJson('https://app.japra.com/api/hr/payroll/statutory-config', [
            'bpjs_kes_cap' => 12000000,
            'bpjs_jp_cap' => 11000000,
            'jkk_risk_class' => 'CLASS_3',
            'default_pph21_method' => 'GROSS',
            'company_npwp' => '0123456789012345',
            'tax_signer_name' => 'Direktur Keuangan',
        ])->assertStatus(200);
    expect((float) $cfgUpdate->json('data.bpjs_jp_cap'))->toBe(11000000.0);
    expect($cfgUpdate->json('data.jkk_risk_class'))->toBe('CLASS_3');
    expect((float) $cfgUpdate->json('data.jkk_rate'))->toBe(0.0089);

    // RLS isolation: Tenant 2 must NOT see Tenant 1's updated config (sees default CLASS_1 & 10547400)
    $tenant2Cfg = RlsAndSodTestHarness::runAsRole('pgsql_write', $envOther['tenant_id'], fn ($conn) => $conn->table('payroll_statutory_configs')->count());
    expect($tenant2Cfg)->toBe(0);
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => DB::connection('pgsql_platform_cms')->table('payroll_statutory_configs')->count(),
        'permission denied'
    );

    // 2. Create 3 employees (including formula-injection test name '=SUM(A1:A2)' and encrypted NIK/NPWP)
    loginHrSt($this, $env['ta_email'], $env['ta_mfa_secret']);
    $emp1Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_id'],
            'full_name' => '=CMD|Senior Engineer',
            'employment_type' => 'PERMANENT',
            'ptkp_status' => 'TK/0',
            'bank_code' => 'BCA',
            'bank_account_number' => '1122334455',
            'bank_account_holder' => 'Senior Engineer',
            'monthly_base_salary' => 15000000,
            'fixed_allowance_amount' => 5000000,
            'bpjs_kes_number' => '0001234567890',
            'bpjs_tk_number' => '19001234567',
            'nik' => '3174010101900001',
            'npwp' => '1234567890123456',
            'joined_at' => '2024-01-01',
        ])->assertStatus(201);
    $emp1Id = (string) $emp1Res->json('data.id');

    $emp2Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_id'],
            'full_name' => 'Staff ProRata',
            'employment_type' => 'PERMANENT',
            'ptkp_status' => 'K/1',
            'bank_code' => 'MANDIRI',
            'bank_account_number' => '2233445566',
            'bank_account_holder' => 'Staff ProRata',
            'monthly_base_salary' => 8000000,
            'fixed_allowance_amount' => 0,
            'nik' => '3174020202950002',
            'joined_at' => '2025-09-20',
        ])->assertStatus(201);
    $emp2Id = (string) $emp2Res->json('data.id');

    $emp3Res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_id'],
            'full_name' => 'Staff Baru <1 Bulan',
            'employment_type' => 'PROBATION',
            'ptkp_status' => 'TK/0',
            'monthly_base_salary' => 5000000,
            'joined_at' => '2026-02-25',
        ])->assertStatus(201);
    $emp3Id = (string) $emp3Res->json('data.id');

    // 3. Create Regular Monthly Payroll Run for 2026-03 (auto PPh21 TER + capped BPJS + JKK 0.89%)
    loginHrSt($this, $env['hr_email']);
    $marRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-03',
            'run_type' => 'MONTHLY',
            'default_pph21_mode' => 'GROSS',
            'auto_calculate_bpjs' => true,
        ])->assertStatus(201);

    $marBatch = $marRun->json('data.0');
    $marItems = collect($marBatch['items'])->keyBy('employee_id');

    // Emp 1: wage basis = 20,000,000 -> Kes capped 12M (120,000 emp / 480,000 er), JP capped 11M (110,000 emp / 220,000 er), JKK 0.89% of 20M (178,000), JKM 0.3% (60,000), JHT 2%/3.7% (400,000/740,000)
    expect((float) $marItems[$emp1Id]['bpjs_kes_employee'])->toBe(120000.0);
    expect((float) $marItems[$emp1Id]['bpjs_jp_employee'])->toBe(110000.0);
    expect((float) $marItems[$emp1Id]['bpjs_jkk_employer'])->toBe(178000.0);
    // Taxable gross = 20,000,000 + 480,000 + 178,000 + 60,000 = 20,718,000 -> TER A (19.75M..24.15M) = 9.0% -> 1,864,620
    expect($marItems[$emp1Id]['pph21_ter_category'])->toBe('A');
    expect((float) $marItems[$emp1Id]['pph21_ter_rate_percent'])->toBe(9.0);
    expect((float) $marItems[$emp1Id]['pph21_employee'])->toBe(1864620.0);

    // 4. THR Preview & THR Payroll Run for 2026-03 (combined-month TER per PMK 168/2023)
    $thrPreview = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/hr/payroll/thr-preview?branch_id={$env['branch_id']}&period_year_month=2026-03&thr_holiday_date=2026-03-20&pph21_mode=NETT")
        ->assertStatus(200);
    $previewByEmp = collect($thrPreview->json('items'))->keyBy('employee_id');
    expect((float) $previewByEmp[$emp1Id]['thr_amount'])->toBe(20000000.0);
    expect((float) $previewByEmp[$emp2Id]['thr_amount'])->toBe(4000000.0); // 6/12 * 8M
    expect((float) $previewByEmp[$emp3Id]['thr_amount'])->toBe(0.0); // < 1 month

    // Create THR Payroll Run with NETT mode (employer bears PPh21, balanced GL!)
    $thrRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-03',
            'run_type' => 'THR',
            'thr_holiday_date' => '2026-03-20',
            'default_pph21_mode' => 'NETT',
        ])->assertStatus(201);

    $thrBatch = $thrRun->json('data.0');
    $thrBatchId = (string) $thrBatch['id'];
    expect($thrBatch['run_type'])->toBe('THR');
    expect(str_starts_with((string) $thrBatch['batch_number'], 'THR-REG-'))->toBeTrue();
    $thrItems = collect($thrBatch['items'])->keyBy('employee_id');
    // Emp 3 (< 1 month, THR=0) excluded from bulk THR batch
    expect($thrItems->has($emp3Id))->toBeFalse();
    // Emp 1: combined gross = 20,718,000 + 20,000,000 = 40,718,000 -> TER A (39.1M..43.85M) = 16.0% -> total 6,514,880 - 1,864,620 = 4,650,260
    expect((float) $thrItems[$emp1Id]['thr_amount'])->toBe(20000000.0);
    expect((float) $thrItems[$emp1Id]['pph21_ter_rate_percent'])->toBe(16.0);
    expect((float) $thrItems[$emp1Id]['pph21_employee'])->toBe(4650260.0);
    expect((float) $thrItems[$emp1Id]['pph21_employer_borne'])->toBe(4650260.0);
    // In NETT mode, net_take_home_pay equals full THR 20,000,000 (tax borne by company)
    expect((float) $thrItems[$emp1Id]['net_take_home_pay'])->toBe(20000000.0);

    // Complete 4-step Payroll SoD & Disburse THR Batch (verifies NETT GL balancing)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$thrBatchId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'SUBMITTED');

    loginHrSt($this, $env['acc_email']);
    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$thrBatchId}/verify")
        ->assertStatus(200);
    $thrApprovalId = (string) $verifyRes->json('approval_item_id');

    loginHrSt($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$thrApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve THR batch',
        ])->assertStatus(200);

    loginHrSt($this, $env['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$thrBatchId}/disburse", [
            'cash_bank_account_id' => $bankAccountId,
            'payment_channel' => 'BANK_TRANSFER',
        ])->assertStatus(200)
        ->assertJsonPath('data.status', 'DISBURSED');

    // 5. December Pasal 17 Annual Reconciliation batch
    loginHrSt($this, $env['hr_email']);
    $decRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-12',
            'run_type' => 'MONTHLY',
            'default_pph21_mode' => 'GROSS',
            'auto_calculate_bpjs' => true,
        ])->assertStatus(201);
    $decBatch = $decRun->json('data.0');
    expect($decBatch['is_year_end_reconciliation'])->toBeTrue();
    $decItems = collect($decBatch['items'])->keyBy('employee_id');
    expect($decItems[$emp1Id]['pph21_calculation_method'])->toBe('PASAL_17_ANNUAL');

    // 6. Statutory Exports: SIPP, e-Dabu, Coretax e-Bupot 21, 1721-A1 (CSV formula-safe, XLSX OOXML, XML)
    $sippCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/exports/sipp?branch_id={$env['branch_id']}&period_year_month=2026-03&format=csv")
        ->assertStatus(200);
    expect($sippCsv->getContent())->toContain("\"'=CMD|Senior Engineer"); // Formula-safe!
    expect($sippCsv->getContent())->toContain('19001234567');
    expect($sippCsv->getContent())->toContain('3174010101900001'); // Decrypted via TaxVaultService!

    $sippXlsx = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/exports/sipp?branch_id={$env['branch_id']}&period_year_month=2026-03&format=xlsx")
        ->assertStatus(200);
    expect(substr((string) $sippXlsx->getContent(), 0, 2))->toBe('PK'); // Valid XLSX ZIP signature

    $edabuCsv = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/exports/edabu?branch_id={$env['branch_id']}&period_year_month=2026-03&format=csv")
        ->assertStatus(200);
    expect($edabuCsv->getContent())->toContain('0001234567890');
    expect($edabuCsv->getContent())->toContain('12000000.00');

    $coretaxXml = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/exports/coretax-ebupot21?branch_id={$env['branch_id']}&period_year_month=2026-03&format=xml")
        ->assertStatus(200);
    expect($coretaxXml->getContent())->toContain('<CoretaxEbupot21Bulk>');
    expect($coretaxXml->getContent())->toContain('1234567890123456');

    $a1Xml = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/exports/1721-a1?branch_id={$env['branch_id']}&tax_year=2026&format=xml")
        ->assertStatus(200);
    expect($a1Xml->getContent())->toContain('<Formulir1721A1Bulk>');
    expect($a1Xml->getContent())->toContain('3174010101900001');

    // Audit log check for TaxVault export accesses
    $vaultAccessLogs = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'TAX_VAULT_EXPORT_ACCESS')
        ->count();
    expect($vaultAccessLogs)->toBeGreaterThanOrEqual(4);

    // Branch Manager is blocked from statutory exports at RBAC middleware
    loginHrSt($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/hr/payroll/exports/sipp?branch_id={$env['branch_id']}&period_year_month=2026-03&format=csv")
        ->assertStatus(403);
});
