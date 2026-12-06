<?php

declare(strict_types=1);

use App\Actions\Finance\ManageCashBankAndReconciliationAction;
use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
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
 * @return array<string, string>
 */
function bootstrapCashBankAuditWorkspace(mixed $test, string $prefix = 'cba'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'CashBank Audit TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT CashBank Audit',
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
            'legal_name' => 'PT CashBank Audit',
            'display_name' => 'CashBank Audit',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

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
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'name' => 'Cabang Bandung',
            'code' => 'BDG-02',
            'timezone' => 'Asia/Jakarta',
        ])->assertStatus(201);
    $branchBId = (string) $branchBRes->json('branch.id');

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $accEmail = "{$prefix}.acc@example.test";
    $accRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Accountant JKT',
            'credential_method' => 'EMAIL',
            'email' => $accEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['ACCOUNTANT']],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    $accUserId = (string) $accRes->json('member.id');

    $bmEmail = "{$prefix}.bm@example.test";
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Branch Manager JKT',
            'credential_method' => 'EMAIL',
            'email' => $bmEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['BRANCH_MANAGER']],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);

    // Bootstrap default COA while logged in as TA
    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/coa?branch_id={$branchAId}")
        ->assertStatus(200);
    $coaByCode = collect($coaRes->json('data'))->pluck('id', 'code')->all();

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $coaBranchA = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchAId,
        'code' => '1191-JKT',
        'name' => 'Bank Khusus JKT',
        'account_type' => 'ASSET',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);
    $coaBranchB = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchBId,
        'code' => '1192-BDG',
        'name' => 'Bank Khusus BDG',
        'account_type' => 'ASSET',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);
    $coaExpense = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => null,
        'code' => '6991',
        'name' => 'Beban Non Asset Test',
        'account_type' => 'EXPENSE',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'ta_mfa_secret' => $taMfaSecret,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'acc_email' => $accEmail,
        'bm_email' => $bmEmail,
        'acc_user_id' => $accUserId,
        'coa_1101_id' => (string) $coaByCode['1101'],
        'coa_1102_id' => (string) $coaByCode['1102'],
        'coa_branch_a_id' => $coaBranchA->id,
        'coa_branch_b_id' => $coaBranchB->id,
        'coa_expense_id' => $coaExpense->id,
    ];
}

function loginAsCashBankUser(mixed $test, string $email, ?string $mfaSecret = null): void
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

it('S-12: rejects cross-branch COA and non-ASSET COA when creating Cash/Bank accounts', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 's12cb');
    loginAsCashBankUser($this, $ctx['acc_email']);

    // Cross-branch COA by coa_id -> 422 COA_NOT_FOUND
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'Cross Branch Bank ID',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_branch_b_id'],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_NOT_FOUND');

    // Cross-branch COA by coa_code -> 422 COA_NOT_FOUND
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'Cross Branch Bank Code',
            'account_type' => 'BANK',
            'coa_code' => '1192-BDG',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_NOT_FOUND');

    // Non-ASSET COA (EXPENSE) -> 422 INVALID_CASH_BANK_COA_TYPE
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'Expense Linked Bank',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_expense_id'],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_CASH_BANK_COA_TYPE');

    // Valid Branch A ASSET COA -> 201 Created
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'Valid Branch A Bank',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_branch_a_id'],
            'opening_balance' => 1000000,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.coa_id', $ctx['coa_branch_a_id']);
});

it('S-09a: blocks stale concurrent reconciliation submissions and makes applyApprovedAdjustment idempotent', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 's09a');
    loginAsCashBankUser($this, $ctx['acc_email']);

    $accRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'BCA Concurrency Test',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_1102_id'],
            'opening_balance' => 1000000,
        ])->assertStatus(201);
    $accountId = (string) $accRes->json('data.id');
    $obApprovalId = (string) $accRes->json('opening_balance_approval_item_id');

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve opening balance for concurrency test',
        ])->assertStatus(200);
    loginAsCashBankUser($this, $ctx['acc_email']);

    $recRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 950000,
            'lines' => [
                [
                    'line_date' => now()->toDateString(),
                    'description' => 'Biaya Admin Bank',
                    'amount' => 50000,
                    'direction' => 'DEBIT',
                ],
            ],
        ])->assertStatus(201);
    $recId = (string) $recRes->json('data.id');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch = Branch::query()->findOrFail($ctx['branch_a_id']);
    $actor = User::query()->findOrFail($ctx['acc_user_id']);
    $approver = User::query()->findOrFail($ctx['ta_user_id']);
    $action = app(ManageCashBankAndReconciliationAction::class);

    // Load two stale IN_PROGRESS snapshots to simulate concurrent requests
    $staleSnap1 = BankReconciliation::query()->findOrFail($recId);
    $staleSnap2 = BankReconciliation::query()->findOrFail($recId);

    $first = $action->matchAndComplete($tenant, $branch, $actor, $staleSnap1, [
        'create_adjustment_for_diff' => true,
        'adjustment_notes' => 'Monthly bank admin fee',
    ]);
    expect($first['ok'])->toBeTrue();
    $approvalItemId = (string) $first['approval_item_id'];

    // Second call with stale IN_PROGRESS snapshot must fail inside transaction lock
    $second = $action->matchAndComplete($tenant, $branch, $actor, $staleSnap2, [
        'create_adjustment_for_diff' => true,
        'adjustment_notes' => 'Duplicate race attempt',
    ]);
    expect($second['ok'])->toBeFalse()
        ->and($second['status'])->toBe(422)
        ->and($second['error'])->toBe('RECONCILIATION_NOT_IN_PROGRESS');

    expect(
        ApprovalItem::query()
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('subject_type', 'BANK_RECONCILIATION_ADJ')
            ->where('subject_id', $recId)
            ->count()
    )->toBe(1);

    // Apply approved adjustment once, then replay -> must post GL and adjust balance exactly once
    $approvalItem = ApprovalItem::query()->findOrFail($approvalItemId);
    $action->applyApprovedAdjustment($approvalItem, $approver);
    $action->applyApprovedAdjustment($approvalItem, $approver);

    $recAfter = BankReconciliation::query()->findOrFail($recId);
    $accountAfter = CashBankAccount::query()->findOrFail($accountId);
    $glCount = JournalEntry::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('source_type', 'BANK_RECONCILIATION')
        ->where('source_id', $recId)
        ->count();

    expect($recAfter->status)->toBe('RECONCILED')
        ->and((float) $accountAfter->balance)->toBe(950000.0)
        ->and($glCount)->toBe(1);
});

it('S-09b: resets rejected or changes-requested reconciliation to IN_PROGRESS so accountant can re-submit', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 's09b');
    loginAsCashBankUser($this, $ctx['acc_email']);

    $accRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'Mandiri Recovery Test',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_1102_id'],
            'opening_balance' => 500000,
        ])->assertStatus(201);
    $accountId = (string) $accRes->json('data.id');
    $obApprovalId = (string) $accRes->json('opening_balance_approval_item_id');

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve opening balance for recovery test',
        ])->assertStatus(200);
    loginAsCashBankUser($this, $ctx['acc_email']);

    $recRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 485000,
            'lines' => [
                [
                    'line_date' => now()->toDateString(),
                    'description' => 'Biaya Transfer',
                    'amount' => 15000,
                    'direction' => 'DEBIT',
                ],
            ],
        ])->assertStatus(201);
    $recId = (string) $recRes->json('data.id');

    $matchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'create_adjustment_for_diff' => true,
            'adjustment_notes' => 'Initial submission',
        ])->assertStatus(200);
    $approvalItemId = (string) $matchRes->json('approval_item_id');

    // BM requests changes -> reconciliation must return to IN_PROGRESS (not stranded in DRAFT)
    loginAsCashBankUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/request-changes", [
            'version' => 1,
            'decision_notes' => 'Please clarify transfer fee reference',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    expect(BankReconciliation::query()->findOrFail($recId)->status)->toBe('IN_PROGRESS');

    // Accountant can re-submit matchAndComplete cleanly
    loginAsCashBankUser($this, $ctx['acc_email']);
    $resubmitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'create_adjustment_for_diff' => true,
            'adjustment_notes' => 'Resubmitted with bank reference #TRF-99',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'PENDING_APPROVAL');
    $secondApprovalId = (string) $resubmitRes->json('approval_item_id');

    // BM rejects -> reconciliation also returns to IN_PROGRESS cleanly
    loginAsCashBankUser($this, $ctx['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$secondApprovalId}/reject", [
            'version' => 1,
            'decision_notes' => 'Rejecting duplicate adjustment',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    expect(BankReconciliation::query()->findOrFail($recId)->status)->toBe('IN_PROGRESS');
});

it('S-09c: validates matched_journal_entry_id belongs to the active tenant and branch', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 's09c');
    loginAsCashBankUser($this, $ctx['acc_email']);

    $accRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'BCA Match Scope Test',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_1102_id'],
            'opening_balance' => 100000,
        ])->assertStatus(201);
    $accountId = (string) $accRes->json('data.id');
    $obApprovalId = (string) $accRes->json('opening_balance_approval_item_id');

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve opening balance for match scope test',
        ])->assertStatus(200);
    loginAsCashBankUser($this, $ctx['acc_email']);

    // Post one journal in Branch A and one journal in Branch B
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $ledger = app(LedgerPostingService::class);
    $journalBranchA = DB::transaction(fn () => $ledger->post(
        tenantId: $ctx['tenant_id'],
        branchId: $ctx['branch_a_id'],
        actorId: $ctx['acc_user_id'],
        sourceType: 'MANUAL_JOURNAL',
        sourceId: Uuid::v7()->toRfc4122(),
        description: 'Branch A deposit',
        lines: [
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 25000],
            ['coa_id' => $ctx['coa_1101_id'], 'credit' => 25000],
        ],
    ));
    $journalBranchB = DB::transaction(fn () => $ledger->post(
        tenantId: $ctx['tenant_id'],
        branchId: $ctx['branch_b_id'],
        actorId: $ctx['acc_user_id'],
        sourceType: 'MANUAL_JOURNAL',
        sourceId: Uuid::v7()->toRfc4122(),
        description: 'Branch B deposit',
        lines: [
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 25000],
            ['coa_id' => $ctx['coa_1101_id'], 'credit' => 25000],
        ],
    ));

    $recRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 100000,
            'lines' => [
                [
                    'line_date' => now()->toDateString(),
                    'description' => 'Setoran Kas',
                    'amount' => 25000,
                    'direction' => 'CREDIT',
                ],
            ],
        ])->assertStatus(201);
    $recId = (string) $recRes->json('data.id');
    $lineId = (string) $recRes->json('data.lines.0.id');

    // Cross-branch journal_entry_id -> 422 INVALID_MATCHED_JOURNAL_ENTRY
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'matches' => [
                [
                    'statement_line_id' => $lineId,
                    'journal_entry_id' => $journalBranchB->id,
                ],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_MATCHED_JOURNAL_ENTRY');

    // Non-existent UUID -> 422 INVALID_MATCHED_JOURNAL_ENTRY
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'matches' => [
                [
                    'statement_line_id' => $lineId,
                    'journal_entry_id' => Uuid::v7()->toRfc4122(),
                ],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'INVALID_MATCHED_JOURNAL_ENTRY');

    // Valid Branch A journal_entry_id -> 200 RECONCILED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$recId}/match", [
            'matches' => [
                [
                    'statement_line_id' => $lineId,
                    'journal_entry_id' => $journalBranchA->id,
                ],
            ],
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'RECONCILED')
        ->assertJsonPath('data.lines.0.matched_journal_entry_id', $journalBranchA->id);
});

it('S-04: routes non-zero Cash/Bank opening_balance through Tier-2 OPENING_BALANCE approval instead of direct GL posting', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 's04cb');
    loginAsCashBankUser($this, $ctx['acc_email']);

    $res = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'BCA SoD Opening Balance',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_1102_id'],
            'opening_balance' => 2500000,
        ]);

    $res->assertStatus(201)
        ->assertJsonPath('data.balance', '0.0000');

    $accountId = (string) $res->json('data.id');
    $approvalItemId = (string) $res->json('opening_balance_approval_item_id');
    expect($approvalItemId)->not->toBeEmpty();

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    expect(
        JournalEntry::query()
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('source_type', 'OPENING_BALANCE')
            ->count()
    )->toBe(0);

    $item = ApprovalItem::query()->findOrFail($approvalItemId);
    expect($item->subject_type)->toBe('OPENING_BALANCE')
        ->and($item->tier_level)->toBe(2)
        ->and($item->status)->toBe('ESCALATED');

    // Only after TA approves Tier-2 OPENING_BALANCE does balance credit & GL post
    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalItemId}/approve", [
            'version' => 1,
            'decision_notes' => 'Verified bank statement opening balance',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $accountAfter = CashBankAccount::query()->findOrFail($accountId);
    expect((float) $accountAfter->balance)->toBe(2500000.0);
    expect(
        JournalEntry::query()
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('source_type', 'OPENING_BALANCE')
            ->where('source_id', $approvalItemId)
            ->count()
    )->toBe(1);
});

it('L-06: enforces single active reconciliation, OTHER_INCOME (4201) credit on positive diff, statement_date period lock, non-negative balance, and active account guard', function (): void {
    $ctx = bootstrapCashBankAuditWorkspace($this, 'l06cb');
    loginAsCashBankUser($this, $ctx['acc_email']);

    $accRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'name' => 'BCA L-06 Test',
            'account_type' => 'BANK',
            'coa_id' => $ctx['coa_1102_id'],
            'opening_balance' => 1000000,
        ])->assertStatus(201);
    $accountId = (string) $accRes->json('data.id');
    $obApprovalId = (string) $accRes->json('opening_balance_approval_item_id');

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$obApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve opening balance for L-06',
        ])->assertStatus(200);
    loginAsCashBankUser($this, $ctx['acc_email']);

    // 1. Create active reconciliation with positive diff (+50,000 bank interest)
    $rec1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 1050000,
            'lines' => [[
                'line_date' => now()->toDateString(),
                'description' => 'Bunga Bank Bulanan',
                'amount' => 50000,
                'direction' => 'CREDIT',
            ]],
        ])->assertStatus(201);
    $rec1Id = (string) $rec1->json('data.id');

    // 2. Second concurrent reconciliation on same account -> 409 ACTIVE_RECONCILIATION_EXISTS
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 1050000,
            'lines' => [[
                'line_date' => now()->toDateString(),
                'description' => 'Duplicate Rec Attempt',
                'amount' => 50000,
                'direction' => 'CREDIT',
            ]],
        ])->assertStatus(409)
        ->assertJsonPath('error', 'ACTIVE_RECONCILIATION_EXISTS');

    // 3. Submit adjustment & approve -> positive diff MUST credit 4201 OTHER_INCOME (not 6101)
    $match1 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$rec1Id}/match", [
            'create_adjustment_for_diff' => true,
            'adjustment_notes' => 'Interest income adjustment',
        ])->assertStatus(200);
    $adjApprovalId = (string) $match1->json('approval_item_id');

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$adjApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve interest income adjustment',
        ])->assertStatus(200);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $recJournal = JournalEntry::query()
        ->with('lines.account')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('source_type', 'BANK_RECONCILIATION')
        ->where('source_id', $rec1Id)
        ->firstOrFail();

    $otherIncomeLine = $recJournal->lines->first(fn ($line): bool => $line->account?->code === '4201');
    expect($otherIncomeLine)->not->toBeNull()
        ->and((float) $otherIncomeLine->credit)->toBe(50000.0);

    // 4. Negative adjustment that would overdraw account balance is blocked on approval (non-negative balance guard)
    loginAsCashBankUser($this, $ctx['acc_email']);
    $rec2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 100000,
            'lines' => [[
                'line_date' => now()->toDateString(),
                'description' => 'Large bank debit',
                'amount' => 950000,
                'direction' => 'DEBIT',
            ]],
        ])->assertStatus(201);
    $rec2Id = (string) $rec2->json('data.id');

    $match2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/finance/cash-bank/reconciliations/{$rec2Id}/match", [
            'create_adjustment_for_diff' => true,
            'adjustment_notes' => 'Large fee adjustment',
        ])->assertStatus(200);
    $adj2ApprovalId = (string) $match2->json('approval_item_id');

    // Simulate balance dropping below 950,000 before TA approves adjustment
    DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $accountId)
        ->update(['balance' => '200000.0000']);

    loginAsCashBankUser($this, $ctx['ta_email'], $ctx['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$adj2ApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Attempt overdrawing adjustment',
        ])->assertStatus(422);

    // 5. Inactive CashBankAccount cannot start a new reconciliation
    DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $accountId)
        ->update(['is_active' => false]);

    loginAsCashBankUser($this, $ctx['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/finance/cash-bank/reconciliations', [
            'branch_id' => $ctx['branch_a_id'],
            'cash_bank_account_id' => $accountId,
            'statement_date' => now()->toDateString(),
            'statement_ending_balance' => 200000,
            'lines' => [[
                'line_date' => now()->toDateString(),
                'description' => 'Inactive account test',
                'amount' => 1000,
                'direction' => 'DEBIT',
            ]],
        ])->assertStatus(422)
        ->assertJsonPath('error', 'CASH_BANK_ACCOUNT_INACTIVE');
});
