<?php

declare(strict_types=1);

use App\Actions\Finance\ResolveShortageClaimAction;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\EmployeeShortageClaim;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\TotpService;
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
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (Accountant, Purchasing, Warehouse),
 * default COA, and a Cash/Bank account.
 *
 * @return array<string, string>
 */
function bootstrapShortageClaimAuditWorkspace(mixed $test, string $prefix = 'scaud'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Shortage Audit TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Shortage Audit',
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Shortage Audit',
            'display_name' => 'Shortage Audit',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'ACCOUNTANT'],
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
        ]);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('email', $taEmail)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode) use ($test, $roleIdsByCode, $branchAId): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchAId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $accountantEmail = "{$prefix}.acc@example.test";
    $cashierOneEmail = "{$prefix}.emp1@example.test";
    $cashierTwoEmail = "{$prefix}.emp2@example.test";

    $accountantUserId = $createMember('Accountant JKT', $accountantEmail, 'ACCOUNTANT');
    $cashierOneUserId = $createMember('Cashier One', $cashierOneEmail, 'PURCHASING');
    $cashierTwoUserId = $createMember('Cashier Two', $cashierTwoEmail, 'PURCHASING');

    // Bootstrap default COA as TA before switching to Accountant
    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200);
    $bankCoaId = (string) collect($coaRes->json('data'))->firstWhere('code', '1102')['id'];

    loginShortageAudit($test, $accountantEmail);

    $bankRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchAId,
            'account_id' => $bankCoaId,
            'name' => 'Kas Operasional JKT',
            'account_type' => 'CASH',
            'opening_balance' => 5000000,
        ])->assertStatus(201);
    $obApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    loginShortageAudit($test, $taEmail, $taMfaSecret);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve initial Kas opening balance',
        ])->assertStatus(200);
    loginShortageAudit($test, $accountantEmail);

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'accountant_id' => $accountantUserId,
        'accountant_email' => $accountantEmail,
        'cashier_one_id' => $cashierOneUserId,
        'cashier_two_id' => $cashierTwoUserId,
        'cash_account_id' => (string) $bankRes->json('data.id'),
    ];
}

function loginShortageAudit(mixed $test, string $email, ?string $mfaSecret = null): void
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

function insertShortageClaim(array $env, string $employeeUserId, float $amount): string
{
    $claimId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('employee_shortage_claims')->insert([
        'id' => $claimId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'employee_user_id' => $employeeUserId,
        'source_type' => 'SHIFT_VARIANCE',
        'source_reference_id' => Uuid::v7()->toRfc4122(),
        'total_claim_amount' => number_format($amount, 4, '.', ''),
        'deducted_amount' => '0.0000',
        'remaining_balance' => number_format($amount, 4, '.', ''),
        'status' => 'OPEN',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    return $claimId;
}

it('locks and re-validates shortage claims on cash settlement and payroll deduction to prevent double settlement (S-07)', function (): void {
    $env = bootstrapShortageClaimAuditWorkspace($this, 'sc07');
    $claimId = insertShortageClaim($env, $env['cashier_one_id'], 1000000.0);

    // Capture a stale in-memory model snapshot before any settlement (simulates concurrent request)
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    /** @var EmployeeShortageClaim $staleClaim */
    $staleClaim = EmployeeShortageClaim::query()->findOrFail($claimId);
    /** @var Tenant $tenant */
    $tenant = Tenant::query()->findOrFail($env['tenant_id']);
    /** @var Branch $branch */
    $branch = Branch::query()->findOrFail($env['branch_a_id']);
    /** @var User $actor */
    $actor = User::query()->findOrFail($env['accountant_id']);

    // 1. Settle Rp 600,000 via HTTP
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/cash-settlement", [
            'amount' => 600000,
            'cash_bank_account_id' => $env['cash_account_id'],
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PARTIALLY_SETTLED');

    // 2. Stale concurrent cash settlement for Rp 600,000 must fail inside lockForUpdate re-validation
    $action = app(ResolveShortageClaimAction::class);
    $staleOverpay = $action->cashSettlement($tenant, $branch, $actor, clone $staleClaim, [
        'amount' => 600000,
        'cash_bank_account_id' => $env['cash_account_id'],
    ]);
    expect($staleOverpay['ok'])->toBeFalse()
        ->and($staleOverpay['status'])->toBe(422)
        ->and($staleOverpay['error'])->toBe('INVALID_SETTLEMENT_AMOUNT');

    // 3. Settle remaining Rp 400,000 -> FULLY_SETTLED
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/cash-settlement", [
            'amount' => 400000,
            'cash_bank_account_id' => $env['cash_account_id'],
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'FULLY_SETTLED');

    // 4. Stale concurrent cash settlement & payroll deduction against now-settled claim must both fail cleanly
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $staleCashAfterFull = $action->cashSettlement($tenant, $branch, $actor, clone $staleClaim, [
        'amount' => 100000,
        'cash_bank_account_id' => $env['cash_account_id'],
    ]);
    expect($staleCashAfterFull['ok'])->toBeFalse()
        ->and($staleCashAfterFull['status'])->toBe(422)
        ->and($staleCashAfterFull['error'])->toBe('CLAIM_ALREADY_RESOLVED');

    $stalePayrollAfterFull = $action->payrollDeduction($tenant, $branch, $actor, clone $staleClaim, [
        'monthly_gross_salary' => 4000000,
        'auto_cap' => true,
    ]);
    expect($stalePayrollAfterFull['ok'])->toBeFalse()
        ->and($stalePayrollAfterFull['status'])->toBe(422)
        ->and($stalePayrollAfterFull['error'])->toBe('CLAIM_ALREADY_RESOLVED');

    // Verify exact Cash/Bank balance (5,000,000 + 600,000 + 400,000 = 6,000,000) and exactly 2 GL entries
    $cashBalance = (float) CashBankAccount::query()->where('id', $env['cash_account_id'])->value('balance');
    $glCount = JournalEntry::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'SHORTAGE_CLAIM_CASH')
        ->where('source_id', $claimId)
        ->count();
    $freshClaim = EmployeeShortageClaim::query()->findOrFail($claimId);

    expect($cashBalance)->toBe(6000000.0)
        ->and($glCount)->toBe(2)
        ->and((float) $freshClaim->deducted_amount)->toBe(1000000.0)
        ->and((float) $freshClaim->remaining_balance)->toBe(0.0);
});

it('enforces SoD self-approval guard on payroll deduction and write-off requests (S-08a)', function (): void {
    $env = bootstrapShortageClaimAuditWorkspace($this, 'sc08a');

    // Create a shortage claim belonging to the Accountant themselves
    $ownClaimId = insertShortageClaim($env, $env['accountant_id'], 500000.0);

    // Accountant cannot self-settle via cash, payroll deduction, or write-off request
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$ownClaimId}/cash-settlement", [
            'amount' => 100000,
            'cash_bank_account_id' => $env['cash_account_id'],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$ownClaimId}/payroll-deduction", [
            'monthly_gross_salary' => 6000000,
            'auto_cap' => true,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$ownClaimId}/request-write-off", [
            'reason' => 'Attempting to self-submit write-off for own shortage claim',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // Claim must remain untouched and no write-off approval item should exist
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$env['tenant_id']]);
    $claim = EmployeeShortageClaim::query()->findOrFail($ownClaimId);
    $woItems = ApprovalItem::query()
        ->where('tenant_id', $env['tenant_id'])
        ->where('subject_type', 'SHORTAGE_CLAIM_WRITE_OFF')
        ->where('subject_id', $ownClaimId)
        ->count();

    expect($claim->status)->toBe('OPEN')
        ->and((float) $claim->remaining_balance)->toBe(500000.0)
        ->and($woItems)->toBe(0);
});

it('enforces authoritative HR salary for PP No. 36/2021 50% cap and blocks client-inflated monthly_gross_salary (S-08b)', function (): void {
    $env = bootstrapShortageClaimAuditWorkspace($this, 'sc08b');

    // Insert authoritative HR employee record for Cashier One with monthly_base_salary = Rp 4,000,000 (50% cap = Rp 2,000,000)
    DB::connection('pgsql_super_admin')->table('employees')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'user_id' => $env['cashier_one_id'],
        'employee_code' => 'EMP-SC-001',
        'full_name' => 'Cashier One',
        'employment_type' => 'PERMANENT',
        'position_title' => 'Cashier',
        'ptkp_status' => 'TK/0',
        'monthly_base_salary' => '4000000.0000',
        'status' => 'ACTIVE',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $claimWithHr = insertShortageClaim($env, $env['cashier_one_id'], 3000000.0);

    // 1. Inflating monthly_gross_salary in request body to Rp 100,000,000 must NOT bypass the Rp 2,000,000 HR cap
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimWithHr}/payroll-deduction", [
            'monthly_gross_salary' => 100000000,
            'amount' => 3000000,
            'auto_cap' => false,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'PP36_DEDUCTION_CAP_EXCEEDED');

    // 2. With auto_cap=true and inflated monthly_gross_salary=100,000,000, deduction is still capped at Rp 2,000,000 (50% of HR 4M)
    $capRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimWithHr}/payroll-deduction", [
            'monthly_gross_salary' => 100000000,
            'auto_cap' => true,
        ])
        ->assertStatus(200);
    expect($capRes->json('deducted_this_cycle'))->toEqual(2000000)
        ->and($capRes->json('carry_forward_balance'))->toEqual(1000000);

    // 3. Fallback behavior for employee without an HR employees record (Cashier Two)
    $claimWithoutHr = insertShortageClaim($env, $env['cashier_two_id'], 1500000.0);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimWithoutHr}/payroll-deduction", [
            'auto_cap' => true,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'GROSS_SALARY_REQUIRED');

    $fallbackRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimWithoutHr}/payroll-deduction", [
            'monthly_gross_salary' => 2000000,
            'auto_cap' => true,
        ])
        ->assertStatus(200);
    expect($fallbackRes->json('deducted_this_cycle'))->toEqual(1000000)
        ->and($fallbackRes->json('carry_forward_balance'))->toEqual(500000);
});

it('enforces L-06 inactive cash account guard and L-07 duplicate write-off + monthly cumulative PP 36/2021 cap guards', function (): void {
    $env = bootstrapShortageClaimAuditWorkspace($this, 'scl07');

    // Seed HR salary = Rp 4,000,000 (monthly 50% cap = Rp 2,000,000) for Cashier One
    DB::connection('pgsql_super_admin')->table('employees')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'user_id' => $env['cashier_one_id'],
        'employee_code' => 'EMP-L07-01',
        'full_name' => 'Cashier One',
        'employment_type' => 'PERMANENT',
        'position_title' => 'Cashier',
        'ptkp_status' => 'TK/0',
        'monthly_base_salary' => '4000000.0000',
        'status' => 'ACTIVE',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $claimId = insertShortageClaim($env, $env['cashier_one_id'], 3500000.0);

    // 1. L-07: Duplicate write-off request on same claim returns 409 WRITE_OFF_ALREADY_PENDING
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/request-write-off", [
            'reason' => 'First write-off escalation',
        ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/request-write-off", [
            'reason' => 'Duplicate write-off escalation',
        ])->assertStatus(409)
        ->assertJsonPath('error', 'WRITE_OFF_ALREADY_PENDING');

    // 2. L-07: Cumulative monthly PP 36/2021 50% cap (Rp 2,000,000/month) across multiple payroll deductions
    $firstDed = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/payroll-deduction", [
            'amount' => 1200000,
            'auto_cap' => false,
        ])->assertStatus(200);
    expect($firstDed->json('deducted_this_cycle'))->toEqual(1200000);

    // Second deduction in same month requesting Rp 1,000,000 (> remaining Rp 800,000 cap) -> 422
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/payroll-deduction", [
            'amount' => 1000000,
            'auto_cap' => false,
        ])->assertStatus(422)
        ->assertJsonPath('error', 'PP36_DEDUCTION_CAP_EXCEEDED');

    // With auto_cap=true, caps at exact remaining Rp 800,000
    $secondDed = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/payroll-deduction", [
            'amount' => 1000000,
            'auto_cap' => true,
        ])->assertStatus(200);
    expect($secondDed->json('deducted_this_cycle'))->toEqual(800000);

    // Third deduction in same month (cap exhausted at 2,000,000) -> 422 even with auto_cap=true
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/payroll-deduction", [
            'auto_cap' => true,
        ])->assertStatus(422)
        ->assertJsonPath('error', 'PP36_DEDUCTION_CAP_EXCEEDED');

    // 3. L-06: Inactive CashBankAccount blocked in cashSettlement
    DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $env['cash_account_id'])
        ->update(['is_active' => false]);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}/cash-settlement", [
            'amount' => 500000,
            'cash_bank_account_id' => $env['cash_account_id'],
        ])->assertStatus(422)
        ->assertJsonPath('error', 'CASH_BANK_ACCOUNT_INACTIVE');
});
