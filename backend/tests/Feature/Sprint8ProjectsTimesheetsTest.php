<?php

declare(strict_types=1);

use App\Actions\Onboarding\PurgeSampleDataAction;
use App\Models\Tenant;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Auth\TotpService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (full team) + Branch B (solo staff/BM),
 * optional PROJECTS activation, customer master, and MFA-enabled TA.
 *
 * @return array<string, string>
 */
function bootstrapProjectsWorkspace(
    mixed $test,
    string $prefix = 's8p',
    string $tier = 'BUSINESS',
    string $status = 'ACTIVE',
    bool $includeProjectsModule = true,
    bool $withBranchB = true,
): array {
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Konsultan',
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
            'legal_name' => 'PT '.$prefix.' Konsultan',
            'display_name' => $prefix.' Konsultan',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Consulting BU',
            'unit_type' => 'SERVICES',
        ]);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat JKT',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $activeModules = $includeProjectsModule ? ['PROJECTS'] : [];
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => $activeModules,
            'active_roles' => ['BRANCH_MANAGER', 'PROJECT_STAFF', 'ACCOUNTANT', 'HR_PAYROLL'],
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
            'status' => $status,
            'subscription_tier' => $tier,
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

    // Optional Branch B with active PROJECTS module (for cross-branch & solo-checker SoD escalation tests)
    $branchBId = '';
    if ($withBranchB) {
        $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/branches', [
                'business_unit_id' => $unitId,
                'name' => 'Cabang Surabaya Solo',
                'code' => 'SBY-02',
                'timezone' => 'Asia/Jakarta',
                'active_modules' => $activeModules,
            ]);
        $branchBRes->assertStatus(201);
        $branchBId = (string) $branchBRes->json('branch.id');
    }

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode, string $branchId) use ($test, $roleIdsByCode): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ]);
        $res->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $staffEmail = "{$prefix}.staff@example.test";
    $bmEmail = "{$prefix}.bm@example.test";
    $acc1Email = "{$prefix}.acc1@example.test";
    $acc2Email = "{$prefix}.acc2@example.test";
    $hrEmail = "{$prefix}.hr@example.test";
    $soloBmEmail = "{$prefix}.solobm@example.test";

    $staffId = $createMember('Staff Proyek A', $staffEmail, 'PROJECT_STAFF', $branchAId);
    $bmId = $createMember('Manager Cabang A', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $acc1Id = $createMember('Akuntan Satu A', $acc1Email, 'ACCOUNTANT', $branchAId);
    $acc2Id = $createMember('Akuntan Verifikator A', $acc2Email, 'ACCOUNTANT', $branchAId);
    $hrId = $createMember('HR Payroll A', $hrEmail, 'HR_PAYROLL', $branchAId);
    $soloBmId = $withBranchB ? $createMember('Solo BM Branch B', $soloBmEmail, 'BRANCH_MANAGER', $branchBId) : '';

    $customerId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $tenantId,
        'code' => 'CLN-001',
        'name' => 'PT Klien Nusantara',
        'phone_number' => '081199887766',
        'payment_terms_days' => 14,
        'credit_limit' => 500000000,
    ]);

    return compact(
        'tenantId',
        'unitId',
        'branchAId',
        'branchBId',
        'customerId',
        'taUserId',
        'taMfaSecret',
        'staffId',
        'bmId',
        'acc1Id',
        'acc2Id',
        'hrId',
        'soloBmId',
        'taEmail',
        'staffEmail',
        'bmEmail',
        'acc1Email',
        'acc2Email',
        'hrEmail',
        'soloBmEmail',
    );
}

function loginAsProjectsUser(mixed $test, string $email, ?string $mfaSecret = null): void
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

it('gates PROJECTS add-on on BASIC plan with MODULE_NOT_IN_PLAN and unlocks on TRIAL, BUSINESS, or active override', function (): void {
    $env = bootstrapProjectsWorkspace($this, 'gate', 'BASIC', 'ACTIVE', false);

    loginAsProjectsUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/projects')
        ->assertStatus(403)
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN');

    // Grant per-tenant active add-on entitlement on BASIC
    $moduleId = DB::connection('pgsql_super_admin')
        ->table('platform_modules')
        ->where('code', 'PROJECTS')
        ->value('id');
    expect($moduleId)->not->toBeNull();

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'module_code' => 'PROJECTS',
        'is_enabled' => true,
        'source' => 'ADDON_SUBSCRIPTION',
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/projects')
        ->assertStatus(200)
        ->assertJsonStructure(['summary', 'projects', 'lookups']);

    // Verify TRIAL also grants PROJECTS entitlement natively
    $trial = bootstrapProjectsWorkspace($this, 'trial', 'TRIAL', 'TRIAL', true, false);
    loginAsProjectsUser($this, $trial['staffEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/projects')
        ->assertStatus(200);
});

it('enforces PostgreSQL FORCE RLS tenant isolation and BRANCH_CONTEXT_MISMATCH', function (): void {
    $tenantA = bootstrapProjectsWorkspace($this, 'rlsa', 'BUSINESS', 'ACTIVE', true);
    $tenantB = bootstrapProjectsWorkspace($this, 'rlsb', 'BUSINESS', 'ACTIVE', true);

    loginAsProjectsUser($this, $tenantA['staffEmail']);
    $createRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'branch_id' => $tenantA['branchAId'],
        'customer_id' => $tenantA['customerId'],
        'name' => 'Tenant A Core Rollout',
        'budget_hours' => 100,
        'contract_value' => 30000000,
        'default_hourly_rate' => 300000,
    ]);
    $createRes->assertStatus(201);
    $projectAId = (string) $createRes->json('project.id');

    // Cross-branch inside Tenant A blocked by BRANCH_CONTEXT_MISMATCH (Branch A staff requesting Branch B scope)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $tenantA['branchBId'],
    ])->getJson('https://app.japra.com/api/projects')
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    // Branch B solo BM cannot mutate or view Tenant A Branch A project via API
    loginAsProjectsUser($this, $tenantA['soloBmEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectAId}")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    // Database FORCE RLS isolation via app_runtime (pgsql_write) role: Tenant B sees 0 rows of Tenant A projects
    $rowsVisibleToB = RlsAndSodTestHarness::runAsRole(
        'pgsql_write',
        $tenantB['tenantId'],
        static fn ($conn): int => $conn->table('projects')->where('id', $projectAId)->count(),
    );
    expect($rowsVisibleToB)->toBe(0);

    // Tenant B user over HTTP also receives 404 (filtered out by FORCE RLS / tenant_id)
    loginAsProjectsUser($this, $tenantB['staffEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectAId}")
        ->assertStatus(404);
});

it('executes full Projects -> Timesheets -> Deliverables -> Billing Approval -> Accountant Invoice -> Verify AR -> Close lifecycle', function (): void {
    Storage::fake('local');
    $env = bootstrapProjectsWorkspace($this, 'full', 'BUSINESS', 'ACTIVE', true);

    // 1. Project Staff creates Project (PROJECT_ACTIVE) & milestone + assigns self
    loginAsProjectsUser($this, $env['staffEmail']);
    $projRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'branch_id' => $env['branchAId'],
        'customer_id' => $env['customerId'],
        'project_code' => 'PRJ-FULL-01',
        'name' => 'Implementasi ERP Multi Cabang',
        'contract_reference' => 'KONTRAK-001/2026',
        'budget_hours' => 80,
        'contract_value' => 40000000,
        'default_hourly_rate' => 250000,
        'start_date' => now()->startOfMonth()->toDateString(),
        'due_date' => now()->addDays(30)->toDateString(),
    ]);
    $projRes->assertStatus(201)->assertJsonPath('project.status', 'PROJECT_ACTIVE');
    $projectId = (string) $projRes->json('project.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/members", [
        'user_id' => $env['staffId'],
        'role_label' => 'LEAD_CONSULTANT',
        'hourly_billing_rate' => 300000,
    ])->assertStatus(200);

    $msRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones", [
        'milestone_code' => 'MS-01',
        'title' => 'Phase 1 Blueprint & UAT',
        'billing_amount' => 10000000,
        'due_date' => now()->addDays(14)->toDateString(),
    ]);
    $msRes->assertStatus(201)->assertJsonPath('milestone.status', 'PENDING');
    $milestoneId = (string) $msRes->json('milestone.id');

    // 2. Log Draft Timesheet (billable + non-billable rows), update, and Submit (TIMESHEET_SUBMITTED)
    $workDate = now()->toDateString();
    $tsCreate = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects/timesheets', [
        'project_id' => $projectId,
        'period_start' => $workDate,
        'period_end' => $workDate,
        'notes' => 'Week 1 workshop & prep',
        'entries' => [
            [
                'milestone_id' => $milestoneId,
                'work_date' => $workDate,
                'task_title' => 'Workshop Kebutuhan Modul',
                'activity_notes' => 'Wawancara user purchasing, finance, dan warehouse.',
                'hours' => 6,
                'is_billable' => true,
            ],
            [
                'milestone_id' => $milestoneId,
                'work_date' => $workDate,
                'task_title' => 'Internal Alignment',
                'activity_notes' => 'Internal kickoff sync meeting.',
                'hours' => 2,
                'is_billable' => false,
            ],
        ],
    ]);
    $tsCreate->assertStatus(201)
        ->assertJsonPath('timesheet.status', 'DRAFT')
        ->assertJsonPath('timesheet.billable_hours', 6)
        ->assertJsonPath('timesheet.non_billable_hours', 2);
    $timesheetId = (string) $tsCreate->json('timesheet.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$timesheetId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('timesheet.status', 'SUBMITTED')
        ->assertJsonPath('escalated', false);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectId}")
        ->assertStatus(200)
        ->assertJsonPath('project.status', 'TIMESHEET_SUBMITTED');

    // SoD Check 1: Staff cannot approve own timesheet (SOD_SELF_APPROVAL)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$timesheetId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(403)->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // 3. Branch Manager approves Timesheet -> APPROVED
    loginAsProjectsUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$timesheetId}/decide", [
        'decision' => 'APPROVE',
        'decision_notes' => 'Jam kerja sesuai log aktivitas.',
    ])->assertStatus(200)->assertJsonPath('timesheet.status', 'APPROVED');

    // Check Project Dashboard summary for Branch Manager
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary')
        ->assertStatus(200)
        ->assertJsonPath('projects_summary.active_projects_count', 1);

    // 4. Staff attaches deliverable proof -> requests billing -> BM approves -> MILESTONE_BILLED
    loginAsProjectsUser($this, $env['staffEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->post("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/deliverables", [
        'file' => UploadedFile::fake()->create('BAST-MS01.pdf', 120, 'application/pdf'),
        'progress_pct' => 100,
        'notes' => 'Ditandatangani PIC klien',
    ])->assertStatus(200)->assertJsonPath('milestone.status', 'DELIVERABLE_UPLOADED');

    $reqBill = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/request-billing", [
        'billing_amount' => 10000000,
        'billing_date' => $workDate,
        'notes' => 'Termin 1 siap ditagihkan',
    ]);
    $reqBill->assertStatus(200)->assertJsonPath('milestone.status', 'BILLING_REQUESTED');

    // Staff cannot issue Sales Invoice (permission + SoD blocked)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/issue-invoice", [
        'tax_rate' => 0.11,
    ])->assertStatus(403);

    // BM approves billing (<= Tier 1 limit)
    loginAsProjectsUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/decide-billing", [
        'decision' => 'APPROVE',
        'decision_notes' => 'Deliverable tervalidasi.',
    ])->assertStatus(200)->assertJsonPath('milestone.status', 'APPROVED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectId}")
        ->assertStatus(200)
        ->assertJsonPath('project.status', 'MILESTONE_BILLED');

    // 5. Accountant #1 issues Sales Invoice & posts balanced GL (Debit AR = 11.1M, Credit 4104 = 10M, Credit VAT = 1.1M)
    loginAsProjectsUser($this, $env['acc1Email']);
    $invRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$milestoneId}/issue-invoice", [
        'customer_id' => $env['customerId'],
        'invoice_date' => $workDate,
        'tax_rate' => 0.11,
        'tax_invoice_no' => '010.000-26.00000011',
    ]);
    $invRes->assertStatus(201)
        ->assertJsonPath('milestone.status', 'INVOICED');
    $invoiceId = (string) $invRes->json('sales_invoice.id');
    $journalId = (string) $invRes->json('journal_entry_id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/projects/{$projectId}")
        ->assertStatus(200)
        ->assertJsonPath('project.status', 'INVOICED');

    // Assert GL lines balance cleanly & use SystemCoaCatalog::PROJECT_REVENUE ('4104')
    $glLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines')
        ->join('chart_of_accounts', 'chart_of_accounts.id', '=', 'journal_entry_lines.coa_id')
        ->where('journal_entry_lines.journal_entry_id', $journalId)
        ->select('chart_of_accounts.code', 'journal_entry_lines.debit', 'journal_entry_lines.credit')
        ->get();

    $sumDebit = $glLines->sum(static fn ($l): float => (float) $l->debit);
    $sumCredit = $glLines->sum(static fn ($l): float => (float) $l->credit);
    expect(round($sumDebit, 2))->toBe(11100000.0)
        ->and(round($sumCredit, 2))->toBe(11100000.0)
        ->and((float) $glLines->firstWhere('code', SystemCoaCatalog::PROJECT_REVENUE)->credit)->toBe(10000000.0);

    $bankId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'name' => 'BCA Operasional Proyek',
            'account_type' => 'BANK',
            'opening_balance' => 1000000,
        ])->assertStatus(201)->json('data.id');

    // 6. Anti-Self-Verify AR: Accountant #1 blocked from verifying own Sales Invoice; Accountant #2 passes!
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/verify-ar", [
        'cash_bank_account_id' => $bankId,
        'transfer_reference' => 'TRX-PRJ-SELF-01',
    ])->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    loginAsProjectsUser($this, $env['acc2Email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/sales/invoices/{$invoiceId}/verify-ar", [
        'cash_bank_account_id' => $bankId,
        'transfer_reference' => 'TRX-PRJ-IND-02',
    ])->assertStatus(200);

    // 7. Read-only HR & Payroll Summary displays APPROVED / BILLED hours cleanly, while HR cannot mutate projects
    loginAsProjectsUser($this, $env['hrEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/projects/timesheets/summary')
        ->assertStatus(200)
        ->assertJsonPath('totals.staff_count', 1)
        ->assertJsonPath('totals.total_approved_hours', 8)
        ->assertJsonPath('totals.billable_hours', 6);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'name' => 'HR Unauthorized Create',
    ])->assertStatus(403);

    // 8. Close completed project
    loginAsProjectsUser($this, $env['staffEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/close")
        ->assertStatus(200)
        ->assertJsonPath('project.status', 'CLOSED');
});

it('enforces PERIOD_LOCKED, solo-branch escalation (SOD_NO_INDEPENDENT_CHECKER), Tier-2 billing escalation, and PurgeSampleDataAction', function (): void {
    $env = bootstrapProjectsWorkspace($this, 'gov', 'BUSINESS', 'ACTIVE', true);

    // Lock period '2026-01' on Branch A
    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-01',
        'status' => 'LOCKED',
        'locked_by' => $env['taUserId'],
        'locked_at' => now(),
    ]);

    loginAsProjectsUser($this, $env['staffEmail']);
    $proj = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'branch_id' => $env['branchAId'],
        'customer_id' => $env['customerId'],
        'name' => 'Governance & Period Lock Project',
        'budget_hours' => 50,
        'contract_value' => 300000000,
    ])->assertStatus(201)->json('project');

    $projectId = (string) $proj['id'];

    // Create draft timesheet in locked period '2026-01-15' -> directly blocked by PERIOD_LOCKED
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects/timesheets', [
        'project_id' => $projectId,
        'period_start' => '2026-01-12',
        'period_end' => '2026-01-18',
        'entries' => [[
            'work_date' => '2026-01-15',
            'task_title' => 'Backdated Entry',
            'activity_notes' => 'Should trigger period lock check immediately',
            'hours' => 4,
            'is_billable' => true,
        ]],
    ])->assertStatus(403)->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Create draft in open period '2026-02', then lock '2026-02' before submit -> submit blocked with PERIOD_LOCKED
    $lockedTsId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects/timesheets', [
        'project_id' => $projectId,
        'period_start' => '2026-02-09',
        'period_end' => '2026-02-15',
        'entries' => [[
            'work_date' => '2026-02-10',
            'task_title' => 'February Draft Entry',
            'activity_notes' => 'Draft saved before period closes',
            'hours' => 4,
            'is_billable' => true,
        ]],
    ])->assertStatus(201)->json('timesheet.id');

    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-02',
        'status' => 'LOCKED',
        'locked_by' => $env['taUserId'],
        'locked_at' => now(),
    ]);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$lockedTsId}/submit")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Deliverable + request-billing dated in locked '2026-01-20' -> PERIOD_LOCKED
    $msId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones", [
        'title' => 'Enterprise Termin',
        'billing_amount' => 250000000,
    ])->assertStatus(201)->json('milestone.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$msId}/deliverables", [
        'file_name' => 'Handover-Signoff.pdf',
        'progress_pct' => 100,
    ])->assertStatus(200);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$msId}/request-billing", [
        'billing_amount' => 250000000,
        'billing_date' => '2026-01-20',
    ])->assertStatus(403)->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // Request billing on current open date -> 250M exceeds BM limit -> escalates to Tier 2 TA
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/{$projectId}/milestones/{$msId}/request-billing", [
        'billing_amount' => 250000000,
        'billing_date' => now()->toDateString(),
    ])->assertStatus(200)->assertJsonPath('tier_level', 2);

    // Solo BM on Branch B submitting a timesheet with no independent BM checker escalates via SOD_NO_INDEPENDENT_CHECKER
    loginAsProjectsUser($this, $env['soloBmEmail']);
    $projB = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects', [
        'branch_id' => $env['branchBId'],
        'name' => 'Solo Branch B Engagement',
        'budget_hours' => 40,
        'contract_value' => 15000000,
    ])->assertStatus(201)->json('project.id');

    $tsBId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/projects/timesheets', [
        'project_id' => $projB,
        'period_start' => now()->toDateString(),
        'period_end' => now()->toDateString(),
        'entries' => [[
            'work_date' => now()->toDateString(),
            'task_title' => 'On-site Advisory',
            'activity_notes' => 'Conducted solo branch operational workshop.',
            'hours' => 5,
            'is_billable' => true,
        ]],
    ])->assertStatus(201)->json('timesheet.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$tsBId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('escalated', true)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    // TA clears Tier-2 escalated timesheet & PurgeSampleDataAction removes only sample rows cleanly
    loginAsProjectsUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/projects/timesheets/{$tsBId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('timesheet.status', 'APPROVED');

    // Seed sample rows across all 5 project_* tables and verify PurgeSampleDataAction purges child-to-parent cleanly
    $sampleProjId = Uuid::v7()->toRfc4122();
    $sampleMsId = Uuid::v7()->toRfc4122();
    $sampleTsId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('projects')->insert([
        'id' => $sampleProjId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'project_code' => 'SAMPLE-PRJ-01',
        'name' => 'Sample Demo Project',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('project_members')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'project_id' => $sampleProjId,
        'user_id' => $env['staffId'],
        'role_label' => 'SAMPLE',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('project_milestones')->insert([
        'id' => $sampleMsId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'project_id' => $sampleProjId,
        'milestone_code' => 'SMP-01',
        'title' => 'Sample Milestone',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('project_timesheets')->insert([
        'id' => $sampleTsId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'project_id' => $sampleProjId,
        'user_id' => $env['staffId'],
        'timesheet_number' => 'SMP-TS-01',
        'period_start' => now()->toDateString(),
        'period_end' => now()->toDateString(),
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('project_timesheet_entries')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'timesheet_id' => $sampleTsId,
        'project_id' => $sampleProjId,
        'milestone_id' => $sampleMsId,
        'user_id' => $env['staffId'],
        'work_date' => now()->toDateString(),
        'task_title' => 'Demo Work',
        'activity_notes' => 'Sample data entry',
        'hours' => 4,
        'is_billable' => true,
        'is_sample_data' => true,
    ]);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $env['tenantId'])
        ->update(['status' => 'TRIAL', 'has_sample_data' => true]);

    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($env['tenantId']);
    $purgeRes = app(PurgeSampleDataAction::class)->execute($tenant);
    expect($purgeRes['http_status'])->toBe(200);

    expect(DB::connection('pgsql_super_admin')->table('projects')->where('id', $sampleProjId)->exists())->toBeFalse()
        ->and(DB::connection('pgsql_super_admin')->table('project_timesheet_entries')->where('project_id', $sampleProjId)->exists())->toBeFalse()
        ->and(DB::connection('pgsql_super_admin')->table('projects')->where('id', $projectId)->exists())->toBeTrue();
});
