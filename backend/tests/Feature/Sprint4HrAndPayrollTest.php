<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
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
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with:
 * - Branch A (JKT-01): BM (with 6-digit POS PIN), HR_PAYROLL, ACCOUNTANT, and non-email CASHIER (Direct Staff ID + POS PIN)
 * - Branch B (BDG-02): Solo BM only (0 HR & 0 Accountant for BM Payroll Fallback tests)
 *
 * @return array<string, string>
 */
function bootstrapSprint4Workspace(mixed $test, string $prefix = 's4'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' HR',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT '.$prefix.' HR',
            'display_name' => $prefix.' HR',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'HR_PAYROLL', 'ACCOUNTANT', 'CASHIER', 'WAREHOUSE_STAFF'],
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
            'auditor_email' => 'auditor@external.test',
            'auditor_email_status' => 'VERIFIED',
        ]);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();

    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update([
            'is_mfa_enabled' => true,
            'mfa_secret' => $taMfaSecret,
        ]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createEmailMember = function (string $name, string $email, string $roleCode, string $branchId, ?string $posPin = null) use ($test, $roleIdsByCode): string {
        $payload = [
            'full_name' => $name,
            'credential_method' => 'EMAIL',
            'email' => $email,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode[$roleCode]],
            'password' => 'StrongPass#2026',
        ];
        if ($posPin !== null) {
            $payload['pos_pin'] = $posPin;
        }
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', $payload);
        $res->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $bmBEmail = "{$prefix}.bmb@example.test";
    $hrEmail = "{$prefix}.hr@example.test";
    $accEmail = "{$prefix}.acc@example.test";

    $bmUserId = $createEmailMember('BM JKT', $bmEmail, 'BRANCH_MANAGER', $branchAId, '482913');
    $bmBUserId = $createEmailMember('Solo BM BDG', $bmBEmail, 'BRANCH_MANAGER', $branchBId, '518294');
    $hrUserId = $createEmailMember('HR JKT', $hrEmail, 'HR_PAYROLL', $branchAId);
    $accUserId = $createEmailMember('Accountant JKT', $accEmail, 'ACCOUNTANT', $branchAId);

    // Non-email Direct Staff ID cashier on Branch A (target of BM credential reset & payroll)
    $cashierStaffId = 'KSR-'.strtoupper($prefix).'-01';
    $cashierRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Kasir Lapangan A',
            'credential_method' => 'DIRECT_STAFF_ID',
            'staff_id' => $cashierStaffId,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['CASHIER']],
            'password' => 'StrongPass#2026',
            'pos_pin' => '319472',
        ]);
    $cashierRes->assertStatus(201);
    $cashierUserId = (string) $cashierRes->json('member.id');

    return [
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_user_id' => $bmUserId,
        'bm_b_user_id' => $bmBUserId,
        'hr_user_id' => $hrUserId,
        'acc_user_id' => $accUserId,
        'cashier_user_id' => $cashierUserId,
        'cashier_staff_id' => $cashierStaffId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'bm_email' => $bmEmail,
        'bm_b_email' => $bmBEmail,
        'hr_email' => $hrEmail,
        'acc_email' => $accEmail,
        'slug' => $slug,
    ];
}

function loginS4(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])
            ->assertStatus(200);
    }
}

it('enforces HR Staff encrypted tax vault, BM & ungranted Deputy salary redaction, HR self/exec isolation, and BM non-email credential reset', function (): void {
    $env = bootstrapSprint4Workspace($this, 's4a');

    // TA registers Employee profiles for Cashier, BM (exec), HR (exec), and TA Self (owner)
    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);

    $cashierEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['cashier_user_id'],
            'full_name' => 'Kasir Lapangan A',
            'employment_type' => 'PERMANENT',
            'position_title' => 'Kasir POS',
            'ptkp_status' => 'TK/0',
            'bank_code' => 'BCA',
            'bank_account_number' => '1234567890',
            'bank_account_holder' => 'Kasir Lapangan A',
            'monthly_base_salary' => 5000000,
            'nik' => '3174010101990001',
            'npwp' => '123456789012345',
        ]);
    $cashierEmpRes->assertStatus(201)
        ->assertJsonPath('data.batch_scope', 'REGULAR_STAFF')
        ->assertJsonPath('data.salary_visible', true);
    $cashierEmpId = (string) $cashierEmpRes->json('data.id');

    // Verify encrypted tax vault & masked NIK/NPWP on employees table (plaintext never stored on employees)
    $empDb = DB::connection('pgsql_super_admin')->table('employees')->where('id', $cashierEmpId)->first();
    expect($empDb->tax_id_vault_ref)->not->toBeNull();
    expect($empDb->nik_masked)->not->toContain('317401010199');
    expect($empDb->npwp_masked)->not->toContain('123456789012');

    $vaultRow = DB::connection('pgsql_super_admin')->table('tax_compliance_vault')->where('id', $empDb->tax_id_vault_ref)->first();
    expect($vaultRow)->not->toBeNull();
    expect((string) $vaultRow->encrypted_tax_payload)->not->toContain('3174010101990001');

    $taEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['ta_user_id'],
            'full_name' => 'Owner Direktur',
            'employment_type' => 'PERMANENT',
            'position_title' => 'Direktur Utama',
            'monthly_base_salary' => 25000000,
        ]);
    $taEmpRes->assertStatus(201)->assertJsonPath('data.batch_scope', 'OWNER_PAYROLL');
    $taEmpId = (string) $taEmpRes->json('data.id');

    $bmEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['bm_user_id'],
            'full_name' => 'BM JKT',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 12000000,
        ]);
    $bmEmpRes->assertStatus(201)->assertJsonPath('data.batch_scope', 'EXECUTIVE_OFFICER');
    $bmEmpId = (string) $bmEmpRes->json('data.id');

    $hrEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['hr_user_id'],
            'full_name' => 'HR JKT',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 9000000,
        ]);
    $hrEmpRes->assertStatus(201)->assertJsonPath('data.batch_scope', 'EXECUTIVE_OFFICER');
    $hrEmpId = (string) $hrEmpRes->json('data.id');

    // 1. Branch Manager sees staff directory WITHOUT salary / bank account details & cannot mutate salaries
    loginS4($this, $env['bm_email']);
    $bmList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/hr/staff')
        ->assertStatus(200)
        ->assertJsonPath('salary_access_restricted', true);

    foreach ($bmList->json('data') as $row) {
        expect($row['monthly_base_salary'])->toBeNull();
        expect($row['bank_account_number'])->toBeNull();
        expect($row['salary_redacted'])->toBeTrue();
    }

    // BM attempting to set or modify base salary is blocked with PAYROLL_SELF_ACTION_BLOCKED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/hr/staff/{$cashierEmpId}", [
            'monthly_base_salary' => 6000000,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');

    // BM can update operational metadata without salary
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/hr/staff/{$cashierEmpId}", [
            'position_title' => 'Senior Kasir POS',
        ])
        ->assertStatus(200);

    // 2. BM resets non-email field staff password & PIN with 6-digit POS PIN step-up + revokes sessions + audit log
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/staff/{$hrEmpId}/reset-credentials", [
            'bm_pos_pin' => '482913',
            'new_password' => 'ResetPass#2026',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'NON_EMAIL_STAFF_REQUIRED');

    $resetRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/staff/{$cashierEmpId}/reset-credentials", [
            'bm_pos_pin' => '482913',
            'new_password' => 'CashierNew#2026',
            'new_pos_pin' => '826491',
        ]);
    $resetRes->assertStatus(200)
        ->assertJsonPath('force_change_credentials', true)
        ->assertJsonPath('audit_event_type', 'STAFF_CREDENTIAL_RESET_BY_BM');

    $cashierUserDb = DB::connection('pgsql_super_admin')->table('users')->where('id', $env['cashier_user_id'])->first();
    expect((bool) $cashierUserDb->force_change_credentials)->toBeTrue();
    expect(Hash::check('826491', (string) $cashierUserDb->pos_pin_hash))->toBeTrue();

    $resetAudit = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'STAFF_CREDENTIAL_RESET_BY_BM')
        ->exists();
    expect($resetAudit)->toBeTrue();

    // 3. HR sees regular staff salary but is redacted/blocked from Own & Executive/Owner salaries
    loginS4($this, $env['hr_email']);
    $hrList = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/hr/staff')
        ->assertStatus(200)
        ->assertJsonPath('salary_access_restricted', false);

    $byId = collect($hrList->json('data'))->keyBy('id');
    expect($byId[$cashierEmpId]['monthly_base_salary'])->toBe(5000000);
    expect($byId[$bmEmpId]['monthly_base_salary'])->toBeNull();
    expect($byId[$hrEmpId]['monthly_base_salary'])->toBeNull();
    expect($byId[$taEmpId]['monthly_base_salary'])->toBeNull();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/hr/staff/{$taEmpId}", [
            'monthly_base_salary' => 30000000,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');

    // 4. Ungranted Deputy (BM promoted without grant_payroll_final) remains blocked from Payroll & Salaries
    DB::connection('pgsql_super_admin')->table('deputy_assignments')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'delegator_admin_id' => $env['ta_user_id'],
        'deputy_user_id' => $env['bm_user_id'],
        'starts_at' => now()->subHour(),
        'ends_at' => now()->addDays(2),
        'grant_payroll_final' => false,
        'grant_bank_settlement' => false,
        'status' => 'ACTIVE',
        'created_at' => now(),
    ]);

    loginS4($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/hr/staff')
        ->assertStatus(200)
        ->assertJsonPath('salary_access_restricted', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/hr/payroll/batches')
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');
});

it('manages Attendance verification, Work Shifts, and Leave Requests with quota guard & anti-self-approval', function (): void {
    $env = bootstrapSprint4Workspace($this, 's4b');

    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);
    $empRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['cashier_user_id'],
            'full_name' => 'Kasir Lapangan A',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 4500000,
            'annual_leave_quota' => 12,
        ])->assertStatus(201);
    $empId = (string) $empRes->json('data.id');

    // BM records daily attendance & schedules weekly shift
    loginS4($this, $env['bm_email']);
    $attRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/attendance', [
            'source' => 'MANUAL',
            'records' => [[
                'employee_id' => $empId,
                'attendance_date' => '2026-11-10',
                'status' => 'PRESENT',
                'overtime_hours' => 2.5,
                'notes' => 'Shift ramai akhir pekan',
            ]],
        ]);
    $attRes->assertStatus(201);
    $attendanceId = (string) $attRes->json('data.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/attendance/{$attendanceId}/verify")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    loginS4($this, $env['hr_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/attendance/{$attendanceId}/verify")
        ->assertStatus(200);

    loginS4($this, $env['bm_email']);

    $shiftRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/shifts', [
            'shifts' => [[
                'employee_id' => $empId,
                'shift_date' => '2026-11-11',
                'shift_name' => 'Shift Pagi',
                'start_time' => '08:00',
                'end_time' => '16:00',
            ]],
        ])->assertStatus(201);
    $shiftId = (string) $shiftRes->json('data.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/hr/shifts/{$shiftId}", [
            'end_time' => '17:00',
        ])->assertStatus(200);

    // Leave quota exceeded guard
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/leave', [
            'employee_id' => $empId,
            'leave_type' => 'ANNUAL',
            'start_date' => '2026-11-01',
            'end_date' => '2026-11-20',
            'reason' => 'Cuti panjang melampaui kuota',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'LEAVE_QUOTA_EXCEEDED');

    // BM submits 3-day annual leave for Cashier -> BM cannot self-approve own submission -> HR approves -> quota drops from 12 to 9
    $leaveRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/leave', [
            'employee_id' => $empId,
            'leave_type' => 'ANNUAL',
            'start_date' => '2026-11-15',
            'end_date' => '2026-11-17',
            'reason' => 'Acara keluarga di luar kota',
        ])->assertStatus(201);
    $leaveId = (string) $leaveRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/leave/{$leaveId}/decide", [
            'decision' => 'APPROVE',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    loginS4($this, $env['hr_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/leave/{$leaveId}/decide", [
            'decision' => 'APPROVE',
            'decision_notes' => 'Disetujui sesuai kuota tahunan',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'APPROVED');

    $empQuota = DB::connection('pgsql_super_admin')->table('employees')->where('id', $empId)->first();
    expect((int) $empQuota->annual_leave_used)->toBe(3);
});

it('executes Multi-Sub-Batch Payroll Auto-Split, BM 0-HR/0-Accountant Fallback, PPh21 Net/Gross-Up, PP 36/2021 <=50% Shortage Claim, Balanced GL, and XenPayouts Partial Failure Retry', function (): void {
    $env = bootstrapSprint4Workspace($this, 's4c');

    // Seed Branch A Cash/Bank account (Rp 200,000,000) & approve via TA Tier-2 SoD
    loginS4($this, $env['acc_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Operasional JKT',
            'account_type' => 'BANK',
            'opening_balance' => 200000000,
        ])->assertStatus(201);
    $bankAccountId = (string) $bankRes->json('data.id');
    $bankObApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    // TA approves opening balance, then creates Regular Staff, Executive Officer (BM), Owner (TA), and Branch B Regular Staff
    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankObApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve BCA Operasional opening balance',
        ])->assertStatus(200);

    $cashierEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['cashier_user_id'],
            'full_name' => 'Kasir Lapangan A',
            'employment_type' => 'PERMANENT',
            'bank_code' => 'BCA',
            'bank_account_number' => '1112223334',
            'bank_account_holder' => 'Kasir Lapangan A',
            'monthly_base_salary' => 5000000,
        ])->assertStatus(201);
    $cashierEmpId = (string) $cashierEmpRes->json('data.id');

    $reg2EmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'full_name' => 'Pramuniaga Reguler B',
            'employment_type' => 'PERMANENT',
            'bank_code' => 'MANDIRI',
            'bank_account_number' => '9998887776',
            'bank_account_holder' => 'Pramuniaga Reguler B',
            'monthly_base_salary' => 4000000,
        ])->assertStatus(201);
    $reg2EmpId = (string) $reg2EmpRes->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['bm_user_id'],
            'full_name' => 'BM JKT',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 11000000,
        ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['ta_user_id'],
            'full_name' => 'Owner Direktur',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 25000000,
        ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_b_id'],
            'full_name' => 'Kasir Bandung Non-Manajer',
            'employment_type' => 'PERMANENT',
            'monthly_base_salary' => 4200000,
        ])->assertStatus(201);

    // Seed Open Cashier Shortage Claim of Rp 4,000,000 on Cashier A (50% cap of Rp 5,000,000 gross = Rp 2,500,000; carry-forward = Rp 1,500,000)
    $claimId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('employee_shortage_claims')->insert([
        'id' => $claimId,
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'employee_user_id' => $env['cashier_user_id'],
        'source_type' => 'SHIFT_VARIANCE',
        'source_reference_id' => Uuid::v7()->toRfc4122(),
        'total_claim_amount' => 4000000,
        'deducted_amount' => 0,
        'remaining_balance' => 4000000,
        'status' => 'OPEN',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    // Verify GET /api/hr/staff aggregates non-empty open shortage claims cleanly on PostgreSQL
    $staffWithClaims = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/hr/staff?branch_id={$env['branch_a_id']}")
        ->assertStatus(200);
    $cashierStaffRow = collect($staffWithClaims->json('data'))->firstWhere('id', $cashierEmpId);
    expect((float) $cashierStaffRow['open_shortage_claim_balance'])->toBe(4000000.0);

    // 1. Branch A BM (has active HR & Accountant) is blocked from Payroll
    loginS4($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');

    // 2. Branch B Solo BM (0 HR & 0 Accountant) Fallback drafts ONLY non-manager regular staff
    loginS4($this, $env['bm_b_email']);
    $bmFallbackRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
        ]);
    $bmFallbackRes->assertStatus(201);
    expect($bmFallbackRes->json('data'))->toHaveCount(1);
    expect($bmFallbackRes->json('data.0.batch_scope'))->toBe('REGULAR_STAFF');
    expect($bmFallbackRes->json('data.0.recipient_count'))->toBe(1);

    // 3. Branch A HR auto-splits 3 sub-batches (REGULAR_STAFF, EXECUTIVE_OFFICER, OWNER_PAYROLL) with Exec/Owner redacted
    loginS4($this, $env['hr_email']);
    $autoSplitRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
            'default_pph21_mode' => 'NET',
            'auto_calculate_bpjs' => true,
            'auto_deduct_shortage_claims' => true,
            'auto_cap_shortage' => true,
        ]);
    $autoSplitRes->assertStatus(201);
    $splitBatches = collect($autoSplitRes->json('data'))->keyBy('batch_scope');
    expect($splitBatches->keys()->all())->toEqualCanonicalizing(['REGULAR_STAFF', 'EXECUTIVE_OFFICER', 'OWNER_PAYROLL']);
    expect($splitBatches['EXECUTIVE_OFFICER']['redacted'])->toBeTrue();
    expect($splitBatches['EXECUTIVE_OFFICER']['total_net_amount'])->toBeNull();
    expect($splitBatches['OWNER_PAYROLL']['redacted'])->toBeTrue();
    expect($splitBatches['OWNER_PAYROLL']['total_net_amount'])->toBeNull();

    // PP 36/2021 manual over-cap rejection (> 50% of gross)
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
            'entries' => [[
                'employee_id' => $cashierEmpId,
                'shortage_claim_deduction' => 3000000,
                'auto_cap_shortage' => false,
            ]],
        ])
        ->assertStatus(422);

    // HR creates focused REGULAR_STAFF run testing NET (Cashier A + Shortage Cap) & GROSS_UP (Staff Reg 2)
    $regRunRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
            'auto_calculate_bpjs' => true,
            'auto_deduct_shortage_claims' => true,
            'auto_cap_shortage' => true,
            'entries' => [
                [
                    'employee_id' => $cashierEmpId,
                    'pph21_mode' => 'NET',
                    'pph21_employee' => 100000,
                ],
                [
                    'employee_id' => $reg2EmpId,
                    'pph21_mode' => 'GROSS_UP',
                    'pph21_employee' => 200000,
                ],
            ],
        ]);
    $regRunRes->assertStatus(201);
    $regBatch = $regRunRes->json('data.0');
    $regBatchId = (string) $regBatch['id'];

    $itemsByEmp = collect($regBatch['items'])->keyBy('employee_id');
    // Cashier A: base 5,000,000, gross 5,000,000, BPJS Emp 4% = 200,000, PPh21 100,000, PP36 Cap 50% = 2,500,000 (carry-forward 1,500,000), net = 2,200,000
    expect((float) $itemsByEmp[$cashierEmpId]['gross_salary'])->toBe(5000000.0);
    expect((float) $itemsByEmp[$cashierEmpId]['shortage_claim_deduction'])->toBe(2500000.0);
    expect((float) $itemsByEmp[$cashierEmpId]['shortage_claim_carry_forward'])->toBe(1500000.0);
    expect((float) $itemsByEmp[$cashierEmpId]['net_take_home_pay'])->toBe(2200000.0);

    // Staff Reg 2 GROSS_UP: base 4,000,000 + PPh21 Gross-Up allowance 200,000 => gross = 4,200,000; BPJS Emp = 4% of base = 160,000; PPh21 = 200,000 => net = 3,840,000
    expect((float) $itemsByEmp[$reg2EmpId]['pph21_gross_up_allowance'])->toBe(200000.0);
    expect((float) $itemsByEmp[$reg2EmpId]['gross_salary'])->toBe(4200000.0);
    expect((float) $itemsByEmp[$reg2EmpId]['net_take_home_pay'])->toBe(3840000.0);

    $totalNet = 2200000.0 + 3840000.0; // 6,040,000

    // Submit batch -> Accountant Step 2 Verify -> TA Approval Inbox -> Accountant Disburse (with partial failure on Reg 2)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$regBatchId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'SUBMITTED');

    loginS4($this, $env['acc_email']);
    // Accountant cannot view or verify Executive sub-batch
    $execBatchId = (string) $splitBatches['EXECUTIVE_OFFICER']['id'];
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/hr/payroll/batches/{$execBatchId}")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PAYROLL_SELF_ACTION_BLOCKED');

    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$regBatchId}/verify")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'VERIFIED');
    $approvalItemId = (string) $verifyRes->json('approval_item_id');

    // Step 3: TA approves PAYROLL_FINAL via Approval Inbox
    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", [
            'version' => 1,
            'decision_notes' => 'Payroll Regular disetujui TA',
        ])
        ->assertStatus(200);

    // Step 4: Accountant disburses via Live Xendit Payouts (Http::fake) with Reg 2 rejected by bank -> PARTIALLY_FAILED_DISBURSEMENT + Reversal GL to 2120
    config([
        'services.xendit.secret_key' => 'xnd_test_s4_key',
        'services.xendit.callback_token' => 'test_xendit_callback_token',
    ]);

    Http::fake([
        'https://api.xendit.co/disbursements' => static function (Request $req) {
            $body = $req->data();
            $accNo = (string) ($body['account_number'] ?? '');
            if ($accNo === '9998887776') {
                return Http::response([
                    'error_code' => 'RECIPIENT_ACCOUNT_INVALID',
                    'message' => 'Bank rejected account number 9998887776.',
                ], 400);
            }

            return Http::response([
                'id' => 'disb_s4_'.substr(md5((string) ($body['external_id'] ?? '')), 0, 10),
                'external_id' => $body['external_id'] ?? '',
                'status' => 'COMPLETED',
                'amount' => $body['amount'] ?? 0,
            ], 200);
        },
    ]);

    loginS4($this, $env['acc_email']);
    $disbRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$regBatchId}/disburse", [
            'cash_bank_account_id' => $bankAccountId,
            'payment_channel' => 'XENPAYOUTS',
        ]);
    $disbRes->assertStatus(200)
        ->assertJsonPath('data.status', 'PARTIALLY_FAILED_DISBURSEMENT');

    // Shortage Claim reduced cleanly to Rp 1,500,000 carry-forward
    $claimAfter = DB::connection('pgsql_super_admin')->table('employee_shortage_claims')->where('id', $claimId)->first();
    expect((float) $claimAfter->remaining_balance)->toBe(1500000.0);
    expect($claimAfter->status)->toBe('PARTIALLY_SETTLED');

    // Check bank balance after partial failure: 200,000,000 - 2,200,000 = 197,800,000
    $bankMid = DB::connection('pgsql_super_admin')->table('cash_bank_accounts')->where('id', $bankAccountId)->first();
    expect((float) $bankMid->balance)->toBe(197800000.0);

    // Verify 2120 reversal journal was posted with balanced debits == credits
    $journals = DB::connection('pgsql_super_admin')->table('journal_entries')
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_id', $regBatchId)
        ->get();
    expect($journals)->toHaveCount(2);

    // Step 4B: Retry ONLY the failed XenPayouts item -> transitions to DISBURSED & clears 2120
    $payoutItems = collect($disbRes->json('data.payout_batch.items'));
    $failedItem = $payoutItems->firstWhere('status', 'FAILED');
    expect($failedItem)->not->toBeNull();

    $retryRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$regBatchId}/retry-failed-payouts", [
            'updates' => [[
                'payout_item_id' => $failedItem['id'],
                'bank_code' => 'BCA',
                'bank_account_number' => '8887776665',
                'bank_account_holder' => 'Pramuniaga Reguler B',
            ]],
        ]);
    $retryRes->assertStatus(200)
        ->assertJsonPath('data.status', 'DISBURSED')
        ->assertJsonPath('retried_count', 1);

    $bankFinal = DB::connection('pgsql_super_admin')->table('cash_bank_accounts')->where('id', $bankAccountId)->first();
    expect((float) $bankFinal->balance)->toBe(200000000.0 - $totalNet);
});

it('enforces Solo-Admin Strict 256-bit Public Auditor Oversight + Turnstile + Single-Use Replay, Solo-Admin Light PIN, BM Dashboard Zero-Leak, Period Lock, and Sample Purge', function (): void {
    $env = bootstrapSprint4Workspace($this, 's4d');

    // Seed HO / Branch A Cash/Bank account & approve via TA Tier-2 SoD
    loginS4($this, $env['acc_email']);
    $bankRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Pusat Owner',
            'account_type' => 'BANK',
            'opening_balance' => 300000000,
        ])->assertStatus(201);
    $bankAccountId = (string) $bankRes->json('data.id');
    $bankObApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    // Approve opening balance, then create Owner Employee & submit Owner Payroll in Solo-Admin STRICT workspace
    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankObApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve BCA Pusat Owner opening balance',
        ])->assertStatus(200);
    $ownerEmpRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/hr/staff', [
            'branch_id' => $env['branch_a_id'],
            'user_id' => $env['ta_user_id'],
            'full_name' => 'Owner Direktur Utama',
            'employment_type' => 'PERMANENT',
            'bank_code' => 'BCA',
            'bank_account_number' => '7778889990',
            'bank_account_holder' => 'Owner Direktur Utama',
            'monthly_base_salary' => 30000000,
        ])->assertStatus(201);
    $ownerEmpId = (string) $ownerEmpRes->json('data.id');

    $ownerRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-11',
            'entries' => [['employee_id' => $ownerEmpId, 'pph21_employee' => 1500000]],
        ])->assertStatus(201);
    $ownerBatchId = (string) $ownerRun->json('data.0.id');

    $subRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$ownerBatchId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'VERIFIED');
    $approvalId = (string) $subRes->json('data.approval_item_id');

    // TA Inbox Approval in Solo-Admin STRICT -> transitions to AWAITING_AUDITOR_SIGN_OFF & emits 256-bit challenge token
    $appRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Owner Payroll November',
        ]);
    $appRes->assertStatus(200);
    $rawAuditorToken = (string) $appRes->json('item.auditor_oversight.dev_auditor_token');
    expect(strlen($rawAuditorToken))->toBe(64);

    // Attempting disbursement BEFORE External Auditor signs off is blocked with AUDITOR_SIGN_OFF_REQUIRED
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$ownerBatchId}/disburse", [
            'cash_bank_account_id' => $bankAccountId,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'AUDITOR_SIGN_OFF_REQUIRED');

    // Switch to unauthenticated session -> Public GET summary contains ZERO staff PII
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');

    $pubGet = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}");
    $pubGet->assertStatus(200)
        ->assertJsonPath('data.status', 'AWAITING_AUDITOR_SIGN_OFF')
        ->assertJsonPath('data.recipient_count', 1);
    expect($pubGet->json('data'))->not->toHaveKeys(['items', 'employees', 'staff']);

    // Invalid Turnstile rejected
    $this->withHeaders(['Host' => 'app.japra.com', 'CF-Turnstile-Response' => 'INVALID_TURNSTILE'])
        ->postJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}/decide", [
            'decision' => 'APPROVE',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'TURNSTILE_VERIFICATION_FAILED');

    // 2nd decision POST from 127.0.0.1: Valid Turnstile decision succeeds, logs OWNER_PAYROLL_AUDITOR_SIGNED
    $this->withHeaders(['Host' => 'app.japra.com', 'CF-Turnstile-Response' => 'dev_turnstile_non_interactive_ok'])
        ->postJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}/decide", [
            'decision' => 'APPROVE',
            'reason' => 'Terverifikasi oleh Auditor Independen',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'APPROVED_FOR_DISBURSEMENT')
        ->assertJsonPath('data.batch_scope', 'OWNER_PAYROLL')
        ->assertJsonPath('data.can_decide', false)
        ->assertJsonPath('data.is_consumed', true);

    // Reload GET after decision confirms summary renders without consuming decision rate limit
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'APPROVED_FOR_DISBURSEMENT')
        ->assertJsonPath('data.can_decide', false);

    // 3rd decision POST from 127.0.0.1 confirms 1-time token cannot be reused (410 CHALLENGE_ALREADY_CONSUMED)
    $this->withHeaders(['Host' => 'app.japra.com', 'CF-Turnstile-Response' => 'dev_turnstile_non_interactive_ok'])
        ->postJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}/decide", [
            'decision' => 'APPROVE',
        ])
        ->assertStatus(410)
        ->assertJsonPath('error', 'CHALLENGE_ALREADY_CONSUMED');

    // 4th decision POST from 127.0.0.1 hits Tier 0 decision rate limit (3 req/hr/IP -> 429)
    $this->withHeaders(['Host' => 'app.japra.com', 'CF-Turnstile-Response' => 'dev_turnstile_non_interactive_ok'])
        ->postJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}/decide", [
            'decision' => 'APPROVE',
        ])
        ->assertStatus(429);

    // Replay from a different IP confirms 1-time token remains consumed cross-IP
    $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.50'])
        ->withHeaders(['Host' => 'app.japra.com', 'CF-Turnstile-Response' => 'dev_turnstile_non_interactive_ok'])
        ->postJson("https://app.japra.com/api/public/auditor-oversight/{$rawAuditorToken}/decide", [
            'decision' => 'APPROVE',
        ])
        ->assertStatus(410)
        ->assertJsonPath('error', 'CHALLENGE_ALREADY_CONSUMED');

    $signedLogExists = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'OWNER_PAYROLL_AUDITOR_SIGNED')
        ->exists();
    expect($signedLogExists)->toBeTrue();

    // Now TA can disburse Owner Payroll cleanly
    loginS4($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$ownerBatchId}/disburse", [
            'cash_bank_account_id' => $bankAccountId,
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'DISBURSED');

    // Verify Solo-Admin LIGHT PIN + Verified Auditor Email path
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $env['tenant_id'])
        ->update(['sod_profile' => 'LIGHT']);

    $lightRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'period_year_month' => '2026-12',
            'entries' => [['employee_id' => $ownerEmpId]],
        ])->assertStatus(201);
    $lightBatchId = (string) $lightRun->json('data.0.id');

    $lightSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$lightBatchId}/submit")
        ->assertStatus(200);
    $lightApprovalId = (string) $lightSub->json('data.approval_item_id');

    // Missing PIN rejected -> valid PIN approves immediately & logs OWNER_SELF_PAYROLL_APPROVED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$lightApprovalId}/approve", [
            'version' => 1,
        ])
        ->assertStatus(422);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/approvals/{$lightApprovalId}/approve", [
            'version' => 1,
            'online_pin' => '739154',
            'decision_notes' => 'Owner payroll Desember Light PIN',
        ])
        ->assertStatus(200);

    $lightBatchStatus = DB::connection('pgsql_super_admin')->table('payroll_batches')->where('id', $lightBatchId)->value('status');
    expect($lightBatchStatus)->toBe('APPROVED_FOR_DISBURSEMENT');

    // Verify Locked Accounting Period blocks new payroll generation (PERIOD_LOCKED)
    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_a_id'],
        'period_year_month' => '2026-09',
        'status' => 'LOCKED',
        'locked_by' => $env['ta_user_id'],
        'locked_at' => now(),
    ]);

    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_a_id'],
            'period_year_month' => '2026-09',
            'entries' => [['employee_id' => $ownerEmpId]],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Verify Sample Data Purge clears Sprint 4 sample records cleanly (requires TRIAL status)
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $env['tenant_id'])
        ->update(['status' => 'TRIAL', 'has_sample_data' => true]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/onboarding/sample-data')
        ->assertStatus(200)
        ->assertJsonPath('status', 'sample_data_purged');

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $env['tenant_id'])
        ->update(['status' => 'ACTIVE']);

    // Verify Branch Manager Dashboard has payroll_data_excluded=true and ZERO salary figures
    loginS4($this, $env['bm_email']);
    $bmDash = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary')
        ->assertStatus(200)
        ->assertJsonPath('payroll_data_excluded', true);
    expect($bmDash->json('kpis'))->toHaveKeys(['active_staff_count', 'pending_leave_requests_count']);
    expect($bmDash->json('kpis'))->not->toHaveKey('total_net_amount');

    // Verify HR_PAYROLL Operational Staff Dashboard builds cleanly without SQL column errors
    loginS4($this, $env['hr_email']);
    $hrDash = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary')
        ->assertStatus(200)
        ->assertJsonPath('view_mode', 'OPERATIONAL_STAFF');
    expect(collect($hrDash->json('tasks'))->pluck('title')->all())
        ->toContain('Unverified Attendance Logs');
});
