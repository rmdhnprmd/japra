<?php

declare(strict_types=1);

use App\Actions\Finance\ManageJournalEntryAction;
use App\Data\StructuredBlockPayload;
use App\Enums\PeriodLockErrorCode;
use App\Exceptions\DomainBlockException;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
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
 * Bootstraps an ACTIVE BUSINESS STRICT tenant with Branch A (JKT-01) and Branch B (BDG-02),
 * an Accountant on Branch A, and initialized system COA accounts.
 *
 * @return array<string, string>
 */
function bootstrapGlCoaAuditWorkspace(mixed $test, string $prefix = 'glcoa'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'GL Audit TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT GL Audit',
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
            'legal_name' => 'PT GL Audit',
            'display_name' => 'GL Audit',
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

    // Bootstrap default system COA accounts while authenticated as TA (write connection)
    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/coa?branch_id={$branchAId}")
        ->assertStatus(200);

    $coaByCode = collect($coaRes->json('data'))->pluck('id', 'code')->all();

    // Create branch-specific sub-accounts for Branch A and Branch B
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$tenantId]);
    $coaBranchA = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchAId,
        'code' => '1198-JKT',
        'name' => 'Kas Khusus JKT',
        'account_type' => 'ASSET',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);
    $coaBranchB = ChartOfAccount::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchBId,
        'code' => '1199-BDG',
        'name' => 'Kas Khusus BDG',
        'account_type' => 'ASSET',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'acc_email' => $accEmail,
        'acc_user_id' => $accUserId,
        'coa_1101_id' => (string) $coaByCode['1101'],
        'coa_1102_id' => (string) $coaByCode['1102'],
        'coa_branch_a_id' => $coaBranchA->id,
        'coa_branch_b_id' => $coaBranchB->id,
    ];
}

function loginGlCoaAuditUser(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);
}

it('rejects self-offsetting manual journals with identical or zero-net accounts (B-01)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 'b01');
    loginGlCoaAuditUser($this, $ctx['acc_email']);

    // 1. Same coa_id on both Debit and Credit lines
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Self-offsetting by coa_id',
        'lines' => [
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 10000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 10000],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'SELF_OFFSETTING_JOURNAL_ENTRY');

    // 2. Mixed coa_id and coa_code resolving to the same account
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Self-offsetting mixed id and code',
        'lines' => [
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 15000, 'credit' => 0],
            ['coa_code' => '1101', 'debit' => 0, 'credit' => 15000],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'SELF_OFFSETTING_JOURNAL_ENTRY');

    // 3. Multi-account zero-net self-offsetting entry
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Multi-account zero-net self-offset',
        'lines' => [
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 10000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 10000],
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 5000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 0, 'credit' => 5000],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'SELF_OFFSETTING_JOURNAL_ENTRY');

    // 4. Valid balanced journal across two distinct accounts succeeds
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Valid transfer Kas to Bank',
        'lines' => [
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 25000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 25000],
        ],
    ])->assertStatus(201);
});

it('locks original journal inside transaction and prevents duplicate reversals (S-03)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 's03');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);
    $original = DB::transaction(fn (): JournalEntry => $ledger->post(
        tenantId: $ctx['tenant_id'],
        branchId: $ctx['branch_a_id'],
        actorId: $ctx['acc_user_id'],
        sourceType: 'MANUAL',
        sourceId: null,
        description: 'Posted journal for reversal concurrency check',
        lines: [
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 50000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 50000],
        ],
        postingDate: Carbon::parse('2026-11-10'),
    ));

    // Keep a stale in-memory copy of $original to simulate a concurrent request
    $staleOriginal = JournalEntry::query()->findOrFail($original->id);
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $branch = Branch::query()->findOrFail($ctx['branch_a_id']);
    $actor = User::query()->findOrFail($ctx['acc_user_id']);

    /** @var ManageJournalEntryAction $action */
    $action = app(ManageJournalEntryAction::class);

    $first = $action->reverse($tenant, $branch, $actor, $original, [
        'reason' => 'First legitimate reversal',
        'posting_date' => '2026-11-11',
    ]);
    expect($first['ok'])->toBeTrue();

    $second = $action->reverse($tenant, $branch, $actor, $staleOriginal, [
        'reason' => 'Concurrent duplicate reversal attempt',
        'posting_date' => '2026-11-11',
    ]);
    expect($second['ok'])->toBeFalse();
    expect($second['status'])->toBe(422);
    expect($second['error'])->toBe('JOURNAL_ALREADY_REVERSED');

    $reversalCount = JournalEntry::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('reversal_of_journal_id', $original->id)
        ->count();
    expect($reversalCount)->toBe(1);
});

it('enforces COA branch scope across manual journals, opening balances, and LedgerPostingService (S-05)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 's05');
    loginGlCoaAuditUser($this, $ctx['acc_email']);

    // 1. Manual journal in Branch A referencing Branch B COA by coa_id -> 422 COA_NOT_FOUND
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Cross-branch COA by id',
        'lines' => [
            ['coa_id' => $ctx['coa_branch_b_id'], 'debit' => 20000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 20000],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'COA_NOT_FOUND');

    // 2. Manual journal in Branch A referencing Branch B COA by coa_code -> 422 COA_NOT_FOUND
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Cross-branch COA by code',
        'lines' => [
            ['coa_code' => '1199-BDG', 'debit' => 20000, 'credit' => 0],
            ['coa_code' => '1101', 'debit' => 0, 'credit' => 20000],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'COA_NOT_FOUND');

    // 3. Opening balance in Branch A referencing Branch B COA -> 422 COA_NOT_FOUND
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/opening-balances', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-01',
        'description' => 'Cross-branch OB attempt',
        'entries' => [
            ['coa_id' => $ctx['coa_branch_b_id'], 'debit' => 100000, 'credit' => 0],
        ],
    ])->assertStatus(422)->assertJsonPath('error', 'COA_NOT_FOUND');

    // 4. Branch A's own branch-specific COA works cleanly in Branch A
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/journals', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-15',
        'description' => 'Same-branch COA allowed',
        'lines' => [
            ['coa_id' => $ctx['coa_branch_a_id'], 'debit' => 20000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 20000],
        ],
    ])->assertStatus(201);

    // 5. Direct LedgerPostingService::post() rejects cross-branch COA by coa_id and coa_code
    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    /** @var LedgerPostingService $ledger */
    $ledger = app(LedgerPostingService::class);

    expect(fn () => DB::transaction(fn () => $ledger->post(
        tenantId: $ctx['tenant_id'],
        branchId: $ctx['branch_a_id'],
        actorId: $ctx['acc_user_id'],
        sourceType: 'MANUAL',
        sourceId: null,
        description: 'Direct cross-branch coa_id',
        lines: [
            ['coa_id' => $ctx['coa_branch_b_id'], 'debit' => 10000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 10000],
        ],
        postingDate: Carbon::parse('2026-11-15'),
    )))->toThrow(InvalidArgumentException::class);

    expect(fn () => DB::transaction(fn () => $ledger->post(
        tenantId: $ctx['tenant_id'],
        branchId: $ctx['branch_a_id'],
        actorId: $ctx['acc_user_id'],
        sourceType: 'MANUAL',
        sourceId: null,
        description: 'Direct cross-branch coa_code',
        lines: [
            ['coa_code' => '1199-BDG', 'debit' => 10000, 'credit' => 0],
            ['coa_code' => '1101', 'debit' => 0, 'credit' => 10000],
        ],
        postingDate: Carbon::parse('2026-11-15'),
    )))->toThrow(InvalidArgumentException::class);
});

it('blocks opening balance submission targeting a locked accounting period (S-06)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 's06');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    AccountingPeriod::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_a_id'],
        'period_year_month' => '2026-01',
        'status' => 'LOCKED',
        'locked_at' => now(),
        'locked_by' => $ctx['acc_user_id'],
    ]);

    loginGlCoaAuditUser($this, $ctx['acc_email']);

    // Submitting opening balance into LOCKED 2026-01 period must be blocked before creating an ApprovalItem
    $blockedRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/opening-balances', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-01-15',
        'description' => 'Locked period OB attempt',
        'entries' => [
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 500000, 'credit' => 0],
        ],
    ])->assertStatus(403)->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $queuedCount = ApprovalItem::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('subject_type', 'OPENING_BALANCE')
        ->count();
    expect($queuedCount)->toBe(0);

    // Submitting opening balance into an open period (2026-02) succeeds
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/finance/opening-balances', [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-02-01',
        'description' => 'Open period OB submission',
        'entries' => [
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 500000, 'credit' => 0],
        ],
    ])->assertStatus(201);
});

it('keeps GET /api/finance/coa strictly read-only on pgsql_read when a system COA is missing (L-01)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 'l01');
    loginGlCoaAuditUser($this, $ctx['acc_email']);

    // Delete a system COA account (e.g., 1132 WIP) and flush write-stickiness cache so GET routes to pgsql_read
    DB::connection('pgsql_super_admin')
        ->table('chart_of_accounts')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('code', '1132')
        ->delete();
    Cache::flush();

    $res = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->getJson("https://app.japra.com/api/finance/coa?branch_id={$ctx['branch_a_id']}");

    $res->assertStatus(200)
        ->assertHeader('X-Japra-Connection', 'pgsql_read');
    expect($res->json('data'))->toBeArray()->not->toBeEmpty();
});

it('sanitizes duplicate COA 422 messages, QueryException/5xx leaks, and renders DomainBlockException cleanly (S-02)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 's02');
    loginGlCoaAuditUser($this, $ctx['acc_email']);

    // 1. Duplicate COA 422 must NOT leak internal DB index name (uq_coa_tenant_code)
    $dupRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson('https://app.japra.com/api/finance/coa', [
        'branch_id' => $ctx['branch_a_id'],
        'code' => '1101',
        'name' => 'Duplicate Cash',
        'account_type' => 'ASSET',
    ]);

    $dupRes->assertStatus(422)
        ->assertJsonPath('error', 'COA_CODE_ALREADY_EXISTS');
    expect((string) $dupRes->json('message'))->not->toContain('uq_coa_tenant_code');

    // 2. QueryException & unhandled 5xx must be sanitized even when APP_DEBUG=true
    config(['app.debug' => true]);
    Route::get('/api/_test/s02-query-boom', static function (): void {
        DB::select('SELECT * FROM nonexistent_table_s02_audit_probe');
    });
    Route::get('/api/_test/s02-runtime-boom', static function (): void {
        throw new RuntimeException('Sensitive internal DB host 127.0.0.1:5432 secret');
    });
    Route::get('/api/_test/s02-domain-block', static function (): void {
        throw new DomainBlockException(
            new StructuredBlockPayload(
                ruleCode: PeriodLockErrorCode::PRE_LOCK_POS_OPEN_SHIFT,
                responseCategory: 'PERIOD_LOCKED',
                i18nKey: 'finance.period_locked',
                userMessage: 'Accounting period is locked.',
            ),
            403,
        );
    });

    $queryBoom = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/_test/s02-query-boom');
    $queryBoom->assertStatus(500)
        ->assertJsonPath('error', 'DATABASE_ERROR');
    expect($queryBoom->getContent())
        ->not->toContain('SQLSTATE')
        ->not->toContain('nonexistent_table_s02_audit_probe')
        ->not->toContain('127.0.0.1')
        ->not->toContain('pgsql');

    $runtimeBoom = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/_test/s02-runtime-boom');
    $runtimeBoom->assertStatus(500)
        ->assertJsonPath('error', 'INTERNAL_SERVER_ERROR');
    expect($runtimeBoom->getContent())
        ->not->toContain('Sensitive internal DB host')
        ->not->toContain('127.0.0.1');

    $blockRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/_test/s02-domain-block');
    $blockRes->assertStatus(403)
        ->assertJsonPath('rule_code', 'PRE_LOCK_POS_OPEN_SHIFT')
        ->assertJsonPath('response_category', 'PERIOD_LOCKED');
});

it('enforces whereUuid 404, consolidation date validation 422, and idempotency middleware on Finance GL/COA/FX routes (W2.4a)', function (): void {
    $ctx = bootstrapGlCoaAuditWorkspace($this, 'w24a');

    // 1. Invalid consolidation dates return 422 (TA has BUSINESS tier entitlement)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/multi-currency/consolidation?date_from=not-a-date')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['date_from']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/finance/multi-currency/consolidation?date_from=2026-12-10&date_to=2026-12-01')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['date_to']);

    // 2. Non-UUID route parameters return 404 (not 500)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson('https://app.japra.com/api/finance/journals/not-a-uuid/reverse', [
        'reason' => 'Invalid UUID probe',
    ])->assertStatus(404);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson('https://app.japra.com/api/finance/ap/not-a-uuid/pay', [])
        ->assertStatus(404);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson('https://app.japra.com/api/finance/multi-currency/fx-transactions/not-a-uuid/settle', [])
        ->assertStatus(404);

    // 3. Idempotency middleware replays identical response on POST /api/finance/journals
    loginGlCoaAuditUser($this, $ctx['acc_email']);
    $idemKey = Uuid::v7()->toRfc4122();
    $payload = [
        'branch_id' => $ctx['branch_a_id'],
        'posting_date' => '2026-11-20',
        'description' => 'Idempotent manual journal test',
        'lines' => [
            ['coa_id' => $ctx['coa_1102_id'], 'debit' => 30000, 'credit' => 0],
            ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 30000],
        ],
    ];

    $first = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => $idemKey,
    ])->postJson('https://app.japra.com/api/finance/journals', $payload)
        ->assertStatus(201);

    $replay = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => $idemKey,
    ])->postJson('https://app.japra.com/api/finance/journals', $payload)
        ->assertStatus(201)
        ->assertHeader('X-Idempotency-Replay', 'true');

    expect($replay->json('approval_item_id'))->toBe($first->json('approval_item_id'));

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $manualCount = ApprovalItem::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('subject_type', 'MANUAL_JOURNAL')
        ->count();
    expect($manualCount)->toBe(1);
});
