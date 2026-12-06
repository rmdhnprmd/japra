<?php

declare(strict_types=1);

use App\Http\Controllers\Workspace\DocumentReminderController;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Finance\FinanceDocumentReminderTargetResolver;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Finance\FinanceStageResponsibilityResolver;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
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
 *   branch_a_id: string,
 *   branch_b_id: string,
 *   ta: User,
 *   bm_a: User,
 *   accountant_a: User,
 *   purchasing_a: User,
 *   cashier_a: User,
 *   bm_b: User,
 *   supplier_id: string
 * }
 */
function bootstrapFinanceDetailFixture(mixed $test): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Strict Finance',
            'email' => 'ta.fin.detail@example.test',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Finance Detail Trace',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taId = (string) $signup->json('user.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Finance Detail Trace',
            'display_name' => 'Finance Detail Trace',
            'slug' => 'fin-det-'.substr($tenantId, 0, 6),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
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
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'ACCOUNTANT', 'CASHIER'],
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
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS', 'sod_profile' => 'STRICT']);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-01',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branchBRes->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createUser = static function (string $name, string $email, string $branchId, string $roleCode) use ($test, $roleIdsByCode): string {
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

    $supplierId = Uuid::v7()->toRfc4122();
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use ($tenantId, $supplierId): void {
        $conn->table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $tenantId,
            'code' => 'SUP-FIN-01',
            'name' => 'PT Supplier Finance',
            'payment_terms_days' => 30,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    });

    $bmAId = $createUser('Budi Manager JKT', 'bm.fin.jkt@example.test', $branchAId, 'BRANCH_MANAGER');
    $accAId = $createUser('Dewi Accountant JKT', 'acc.fin.jkt@example.test', $branchAId, 'ACCOUNTANT');
    $purAId = $createUser('Siti Purchasing JKT', 'pur.fin.jkt@example.test', $branchAId, 'PURCHASING');
    $cashierAId = $createUser('Kasir Andi JKT', 'cash.fin.jkt@example.test', $branchAId, 'CASHIER');
    $bmBId = $createUser('Rudi Manager BDG', 'bm.fin.bdg@example.test', $branchBId, 'BRANCH_MANAGER');

    /** @var Tenant $tenant */
    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($tenantId);

    $users = [
        'ta' => User::on('pgsql_super_admin')->findOrFail($taId),
        'bm_a' => User::on('pgsql_super_admin')->findOrFail($bmAId),
        'accountant_a' => User::on('pgsql_super_admin')->findOrFail($accAId),
        'purchasing_a' => User::on('pgsql_super_admin')->findOrFail($purAId),
        'cashier_a' => User::on('pgsql_super_admin')->findOrFail($cashierAId),
        'bm_b' => User::on('pgsql_super_admin')->findOrFail($bmBId),
    ];

    auth('web')->logout();

    return [
        'tenant' => $tenant,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta' => $users['ta'],
        'bm_a' => $users['bm_a'],
        'accountant_a' => $users['accountant_a'],
        'purchasing_a' => $users['purchasing_a'],
        'cashier_a' => $users['cashier_a'],
        'bm_b' => $users['bm_b'],
        'supplier_id' => $supplierId,
    ];
}

it('resolves Finance trace, responsibility, and reminder container bindings', function (): void {
    $traceService = app(FinanceDocumentTraceService::class);
    $stageResolver = app(FinanceStageResponsibilityResolver::class);
    $reminderResolver = app(FinanceDocumentReminderTargetResolver::class);
    $reminderController = app(DocumentReminderController::class);

    expect($traceService)->toBeInstanceOf(FinanceDocumentTraceService::class);
    expect($stageResolver)->toBeInstanceOf(FinanceStageResponsibilityResolver::class);
    expect($reminderController)->toBeInstanceOf(DocumentReminderController::class);

    expect($reminderResolver->supports('BANK_RECONCILIATION'))->toBeTrue();
    expect($reminderResolver->supports('ACCOUNTING_PERIOD'))->toBeTrue();
    expect($reminderResolver->supports('SHORTAGE_CLAIM'))->toBeTrue();
    expect($reminderResolver->supports('TAX_AMENDMENT'))->toBeTrue();
    expect($reminderResolver->supports('PURCHASE_ORDER'))->toBeFalse();
});

it('serves all 6 Finance show() endpoints with tenant/branch guards, trace, and reminders', function (): void {
    $fx = bootstrapFinanceDetailFixture($this);
    $tenantId = $fx['tenant']->id;
    $branchAId = $fx['branch_a_id'];

    $billId = Uuid::v7()->toRfc4122();
    $journalId = Uuid::v7()->toRfc4122();
    $manualApprovalId = Uuid::v7()->toRfc4122();
    $cashAccountId = Uuid::v7()->toRfc4122();
    $recId = Uuid::v7()->toRfc4122();
    $recApprovalId = Uuid::v7()->toRfc4122();
    $periodId = Uuid::v7()->toRfc4122();
    $reopenApprovalId = Uuid::v7()->toRfc4122();
    $claimId = Uuid::v7()->toRfc4122();
    $taxId = Uuid::v7()->toRfc4122();

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use (
        $tenantId,
        $branchAId,
        $fx,
        $billId,
        $journalId,
        $manualApprovalId,
        $cashAccountId,
        $recId,
        $recApprovalId,
        $periodId,
        $reopenApprovalId,
        $claimId,
        $taxId
    ): void {
        $coaAssetId = Uuid::v7()->toRfc4122();
        $coaExpenseId = Uuid::v7()->toRfc4122();
        $conn->table('chart_of_accounts')->insert([
            [
                'id' => $coaAssetId,
                'tenant_id' => $tenantId,
                'branch_id' => null,
                'code' => '1120-TEST',
                'name' => 'Bank Test',
                'account_type' => 'ASSET',
            ],
            [
                'id' => $coaExpenseId,
                'tenant_id' => $tenantId,
                'branch_id' => null,
                'code' => '5100-TEST',
                'name' => 'Expense Test',
                'account_type' => 'EXPENSE',
            ],
        ]);
        $coaIds = [$coaAssetId, $coaExpenseId];

        $conn->table('supplier_bills')->insert([
            'id' => $billId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'supplier_id' => $fx['supplier_id'],
            'bill_number' => 'BILL-FIN-001',
            'status' => 'APPROVED',
            'total_amount' => 1500000,
            'paid_amount' => 0,
            'due_date' => now()->addDays(30)->toDateString(),
            'created_by' => $fx['purchasing_a']->id,
            'verified_by' => $fx['accountant_a']->id,
            'verified_at' => now()->subHour(),
            'approved_by' => $fx['bm_a']->id,
            'approved_at' => now()->subMinutes(30),
            'created_at' => now()->subHours(2),
        ]);

        $conn->table('cash_bank_accounts')->insert([
            'id' => $cashAccountId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'coa_id' => $coaAssetId,
            'name' => 'Bank BCA Operasional',
            'account_type' => 'BANK',
            'bank_name' => 'BCA',
            'account_number' => '1234567890',
            'balance' => 25000000,
            'is_active' => true,
        ]);

        $conn->table('approval_items')->insert([
            'id' => $manualApprovalId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'subject_type' => 'MANUAL_JOURNAL',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'MJ-REF-001',
            'subject_summary' => 'Manual adjustment',
            'maker_user_id' => $fx['accountant_a']->id,
            'amount' => 500000,
            'tier_level' => 1,
            'status' => 'APPROVED',
            'sla_due_at' => now()->addDay(),
            'decided_by' => $fx['bm_a']->id,
            'decided_at' => now()->subMinutes(20),
            'timeline' => json_encode([
                ['action' => 'SUBMITTED', 'actor_id' => $fx['accountant_a']->id, 'actor_name' => $fx['accountant_a']->full_name, 'at' => now()->subMinutes(40)->toIso8601String()],
                ['action' => 'APPROVED', 'actor_id' => $fx['bm_a']->id, 'actor_name' => $fx['bm_a']->full_name, 'at' => now()->subMinutes(20)->toIso8601String()],
            ]),
            'created_at' => now()->subMinutes(40),
            'updated_at' => now()->subMinutes(20),
        ]);

        $conn->table('journal_entries')->insert([
            'id' => $journalId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'journal_number' => 'JRN-FIN-001',
            'source_type' => 'MANUAL',
            'source_id' => $manualApprovalId,
            'posting_date' => now()->toDateString(),
            'transaction_date' => now(),
            'status' => 'POSTED',
            'description' => 'Manual GL accrual test',
            'created_by' => $fx['accountant_a']->id,
            'created_at' => now()->subMinutes(20),
        ]);

        $conn->table('journal_entry_lines')->insert([
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'journal_entry_id' => $journalId,
                'coa_id' => $coaIds[0],
                'debit' => 500000,
                'credit' => 0,
                'memo' => 'Debit side',
            ],
            [
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'journal_entry_id' => $journalId,
                'coa_id' => $coaIds[1] ?? $coaIds[0],
                'debit' => 0,
                'credit' => 500000,
                'memo' => 'Credit side',
            ],
        ]);

        $conn->table('bank_reconciliations')->insert([
            'id' => $recId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'cash_bank_account_id' => $cashAccountId,
            'reconciliation_number' => 'REC-FIN-001',
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 25050000,
            'book_balance_snapshot' => 25000000,
            'difference_amount' => 50000,
            'status' => 'PENDING_APPROVAL',
            'reconciled_by' => $fx['accountant_a']->id,
            'created_at' => now()->subMinutes(30),
        ]);

        $conn->table('approval_items')->insert([
            'id' => $recApprovalId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'subject_type' => 'BANK_RECONCILIATION_ADJ',
            'subject_id' => $recId,
            'subject_reference' => 'REC-FIN-001',
            'subject_summary' => 'Bank variance adjustment',
            'maker_user_id' => $fx['accountant_a']->id,
            'amount' => 50000,
            'tier_level' => 1,
            'status' => 'PENDING',
            'sla_due_at' => now()->addDay(),
            'timeline' => json_encode([]),
            'created_at' => now()->subMinutes(15),
            'updated_at' => now()->subMinutes(15),
        ]);

        $conn->table('accounting_periods')->insert([
            'id' => $periodId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'period_year_month' => '2026-10',
            'status' => 'LOCKED',
            'reopen_count' => 0,
            'locked_by' => $fx['accountant_a']->id,
            'locked_at' => now()->subDay(),
        ]);

        $conn->table('approval_items')->insert([
            'id' => $reopenApprovalId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'subject_type' => 'PERIOD_REOPEN',
            'subject_id' => $periodId,
            'subject_reference' => '2026-10',
            'subject_summary' => 'Reopen for audit accrual',
            'maker_user_id' => $fx['bm_a']->id,
            'amount' => 0,
            'tier_level' => 2,
            'status' => 'PENDING',
            'sla_due_at' => now()->addDay(),
            'timeline' => json_encode([]),
            'created_at' => now()->subMinutes(10),
            'updated_at' => now()->subMinutes(10),
        ]);

        $conn->table('employee_shortage_claims')->insert([
            'id' => $claimId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'employee_user_id' => $fx['cashier_a']->id,
            'source_type' => 'SHIFT_VARIANCE',
            'source_reference_id' => Uuid::v7()->toRfc4122(),
            'total_claim_amount' => 300000,
            'deducted_amount' => 0,
            'remaining_balance' => 300000,
            'status' => 'OPEN',
        ]);

        $conn->table('tax_amendment_records')->insert([
            'id' => $taxId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'original_period_ym' => '2026-10',
            'amended_period_ym' => '2026-11',
            'tax_type' => 'PPN',
            'dpp_amount' => 1000000,
            'tax_amount' => 110000,
            'status' => 'TAX_RETROACTIVE_AMENDMENT_REQUIRED',
        ]);
    });

    Sanctum::actingAs($fx['accountant_a']);

    // 1. AP Bill show()
    $apRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/ap/{$billId}");
    $apRes->assertStatus(200)
        ->assertJsonPath('data.bill_number', 'BILL-FIN-001')
        ->assertJsonPath('data.trace.current_stage_key', 'payment');
    expect($apRes->json('cash_bank_accounts'))->toHaveCount(1);

    // 2. Journal show() + MANUAL_JOURNAL audit_timeline + total_debit/credit
    Sanctum::actingAs($fx['accountant_a']);
    $jrnRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/journals/{$journalId}");
    $jrnRes->assertStatus(200)
        ->assertJsonPath('data.journal_number', 'JRN-FIN-001')
        ->assertJsonPath('data.trace.flow_key', 'finance_journal');
    expect((float) $jrnRes->json('data.total_debit'))->toBe(500000.0);
    expect($jrnRes->json('data.audit_timeline'))->toHaveCount(2);

    // 3. Bank Rec show() + variance responsibility excludes maker_user_id (accountant_a), includes bm_a
    Sanctum::actingAs($fx['accountant_a']);
    $recRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}");
    $recRes->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'variance_approval');
    $varStep = collect($recRes->json('data.trace.steps'))->firstWhere('key', 'variance_approval');
    expect(collect($varStep['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toContain($fx['bm_a']->id)
        ->not->toContain($fx['accountant_a']->id);

    // Accountant A sends reminder for BANK_RECONCILIATION variance_approval -> 200
    Sanctum::actingAs($fx['accountant_a']);
    $remRec = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'BANK_RECONCILIATION',
            'document_id' => $recId,
            'stage_key' => 'variance_approval',
        ]);
    $remRec->assertStatus(200)->assertJsonPath('data.recipient_count', 1);

    // 4. Period show() -> 3 pre_lock_guards + PERIOD_REOPEN targets TA only
    Sanctum::actingAs($fx['accountant_a']);
    $periodRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/periods/{$periodId}");
    $periodRes->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'reopen');
    expect($periodRes->json('data.pre_lock_guards'))->toHaveCount(3);
    $reopenStep = collect($periodRes->json('data.trace.steps'))->firstWhere('key', 'reopen');
    expect(collect($reopenStep['next_responsibility']['eligible_users'])->pluck('id')->all())
        ->toBe([$fx['ta']->id]);

    Sanctum::actingAs($fx['accountant_a']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'ACCOUNTING_PERIOD',
            'document_id' => $periodId,
            'stage_key' => 'reopen',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.recipient_count', 1);

    // 5. Shortage Claim show() + cash_bank_accounts + reminder
    Sanctum::actingAs($fx['accountant_a']);
    $claimRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/shortage-claims/{$claimId}");
    $claimRes->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'resolution');
    expect($claimRes->json('cash_bank_accounts'))->toHaveCount(1);

    Sanctum::actingAs($fx['bm_a']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'SHORTAGE_CLAIM',
            'document_id' => $claimId,
            'stage_key' => 'resolution',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.recipient_count', 1);

    // 6. Tax Amendment show() + reminder (TA sends reminder to Accountant A)
    Sanctum::actingAs($fx['accountant_a']);
    $taxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/tax-amendments/{$taxId}");
    $taxRes->assertStatus(200)
        ->assertJsonPath('data.trace.current_stage_key', 'draft_export');

    Sanctum::actingAs($fx['ta']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/documents/reminders', [
            'document_type' => 'TAX_AMENDMENT',
            'document_id' => $taxId,
            'stage_key' => 'draft_export',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.recipient_count', 1);

    // UUID guard returns 404 (whereUuid) and cross-branch bm_b returns 403
    Sanctum::actingAs($fx['accountant_a']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/journals/not-a-uuid')
        ->assertStatus(404);

    Sanctum::actingAs($fx['bm_b']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/periods/{$periodId}")
        ->assertStatus(403);
});

it('loads cross-connection complianceDecider and suppresses reopen responsibility during compliance clearance', function (): void {
    $fx = bootstrapFinanceDetailFixture($this);
    $tenantId = $fx['tenant']->id;
    $branchAId = $fx['branch_a_id'];

    $platformUserId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $platformUserId,
        'full_name' => 'Platform Compliance Officer',
        'email' => 'compliance-'.substr($platformUserId, 0, 8).'@japra.com',
        'password_hash' => bcrypt('Secret#12345'),
        'platform_role' => 'PLATFORM_SUPPORT',
        'status' => 'ACTIVE',
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $periodId = Uuid::v7()->toRfc4122();
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, static function ($conn) use (
        $periodId,
        $tenantId,
        $branchAId,
        $fx,
        $platformUserId
    ): void {
        $conn->table('accounting_periods')->insert([
            'id' => $periodId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchAId,
            'period_year_month' => '2026-10',
            'status' => 'PENDING_COMPLIANCE_CLEARANCE',
            'locked_by' => $fx['accountant_a']->id,
            'locked_at' => now()->subDays(5),
            'reopen_count' => 2,
            'compliance_clearance_status' => 'APPROVED',
            'compliance_decided_by' => $platformUserId,
            'compliance_decided_at' => now()->subHour(),
        ]);
    });

    Sanctum::actingAs($fx['accountant_a']);
    $res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/periods/{$periodId}");

    $res->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_COMPLIANCE_CLEARANCE')
        ->assertJsonPath('data.compliance_decided_by_name', 'Platform Compliance Officer')
        ->assertJsonPath('data.trace.current_stage_key', 'reopen');

    $reopenStep = collect($res->json('data.trace.steps'))->firstWhere('key', 'reopen');
    expect($reopenStep['next_responsibility'] ?? null)->toBeNull();
});
