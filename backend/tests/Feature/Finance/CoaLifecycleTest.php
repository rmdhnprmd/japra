<?php

declare(strict_types=1);

use App\Models\ChartOfAccount;
use App\Services\Accounting\LedgerPostingService;
use Illuminate\Support\Carbon;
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
 * @return array<string, string>
 */
function bootstrapCoaLifecycleWorkspace(mixed $test, string $prefix = 'coalife'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'CoA Lifecycle TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => "PT {$prefix}",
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
            'legal_name' => "PT {$prefix}",
            'display_name' => $prefix,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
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

    $purchasingEmail = "{$prefix}.purchasing@example.test";
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Purchasing Staff',
            'credential_method' => 'EMAIL',
            'email' => $purchasingEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['PURCHASING']],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);

    $coaRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/finance/coa?branch_id={$branchAId}")
        ->assertStatus(200);
    $coaByCode = collect($coaRes->json('data'))->pluck('id', 'code')->all();

    return [
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'acc_user_id' => $accUserId,
        'branch_a_id' => $branchAId,
        'branch_b_id' => $branchBId,
        'ta_email' => $taEmail,
        'acc_email' => $accEmail,
        'purchasing_email' => $purchasingEmail,
        'coa_1101_id' => (string) $coaByCode['1101'],
        'coa_1102_id' => (string) $coaByCode['1102'],
    ];
}

function loginCoaLifecycleUser(mixed $test, string $email): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);
}

it('rejects editing, archiving, and deleting system accounts with 422', function (): void {
    $ctx = bootstrapCoaLifecycleWorkspace($this, 'syslock');
    loginCoaLifecycleUser($this, $ctx['acc_email']);

    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']])
        ->patchJson("https://app.japra.com/api/finance/coa/{$ctx['coa_1101_id']}", [
            'name' => 'Renamed Cash',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_SYSTEM_LOCKED')
        ->assertJsonPath('message', 'System accounts cannot be modified.');

    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']])
        ->patchJson("https://app.japra.com/api/finance/coa/{$ctx['coa_1101_id']}/status", [
            'is_active' => false,
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_SYSTEM_LOCKED')
        ->assertJsonPath('message', 'System accounts cannot be archived.');

    $this->withHeaders(['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']])
        ->deleteJson("https://app.japra.com/api/finance/coa/{$ctx['coa_1101_id']}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_SYSTEM_LOCKED')
        ->assertJsonPath('message', 'System accounts cannot be deleted.');
});

it('supports full edit, duplicate code rejection, archive/reactivate, filtering, and hard delete for unused custom accounts', function (): void {
    $ctx = bootstrapCoaLifecycleWorkspace($this, 'unused');
    loginCoaLifecycleUser($this, $ctx['acc_email']);
    $headers = ['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']];

    $created = $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '6190',
            'name' => 'Beban Parkir',
            'account_type' => 'EXPENSE',
            'branch_id' => null,
            'is_interbranch_clearing' => false,
        ])
        ->assertStatus(201)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.is_used', false);

    $accountId = (string) $created->json('data.id');

    // Duplicate code check (1101 already exists)
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountId}", [
            'code' => '1101',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_CODE_ALREADY_EXISTS');

    // Full edit of unused custom account
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountId}", [
            'code' => '6195',
            'name' => 'Beban Parkir & Tol',
            'account_type' => 'ASSET',
            'branch_id' => $ctx['branch_a_id'],
            'is_interbranch_clearing' => true,
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.code', '6195')
        ->assertJsonPath('data.name', 'Beban Parkir & Tol')
        ->assertJsonPath('data.account_type', 'ASSET')
        ->assertJsonPath('data.branch_id', $ctx['branch_a_id'])
        ->assertJsonPath('data.is_interbranch_clearing', true)
        ->assertJsonPath('data.is_active', true)
        ->assertJsonPath('data.is_used', false);

    // Archive account
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountId}/status", [
            'is_active' => false,
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.is_active', false)
        ->assertJsonPath('data.is_used', false);

    // Default GET returns all (including archived), active_only=true excludes archived, status=archived returns only archived
    $allIds = collect($this->withHeaders($headers)
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200)
        ->json('data'))->pluck('id')->all();
    expect($allIds)->toContain($accountId);

    $activeOnlyIds = collect($this->withHeaders($headers)
        ->getJson('https://app.japra.com/api/finance/coa?active_only=true')
        ->assertStatus(200)
        ->json('data'))->pluck('id')->all();
    expect($activeOnlyIds)->not->toContain($accountId);

    $archivedOnlyIds = collect($this->withHeaders($headers)
        ->getJson('https://app.japra.com/api/finance/coa?status=archived')
        ->assertStatus(200)
        ->json('data'))->pluck('id')->all();
    expect($archivedOnlyIds)->toBe([$accountId]);

    // Reactivate account
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountId}/status", [
            'is_active' => true,
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.is_active', true);

    // Hard delete unused account
    $this->withHeaders($headers)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$accountId}")
        ->assertStatus(200)
        ->assertJsonPath('deleted_id', $accountId);

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    expect(ChartOfAccount::query()->find($accountId))->toBeNull();

    // Verify audit events were logged
    $eventTypes = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('target_id', $accountId)
        ->pluck('event_type')
        ->all();

    expect($eventTypes)->toContain('COA_ACCOUNT_CREATED')
        ->toContain('COA_ACCOUNT_UPDATED')
        ->toContain('COA_ACCOUNT_DEACTIVATED')
        ->toContain('COA_ACCOUNT_REACTIVATED')
        ->toContain('COA_ACCOUNT_DELETED');
});

it('restricts used custom accounts to name-only edits and blocks hard delete across journals, cash/bank, and pending opening balances', function (): void {
    $ctx = bootstrapCoaLifecycleWorkspace($this, 'used');
    loginCoaLifecycleUser($this, $ctx['acc_email']);
    $headers = ['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']];

    // 1. Account used in a posted journal entry
    $journalCoaId = (string) $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '6281',
            'name' => 'Beban Internet',
            'account_type' => 'EXPENSE',
        ])->assertStatus(201)->json('data.id');

    DB::transaction(function () use ($ctx, $journalCoaId): void {
        DB::statement("SELECT set_config('app.current_tenant_id', ?, true)", [$ctx['tenant_id']]);
        app(LedgerPostingService::class)->post(
            tenantId: $ctx['tenant_id'],
            branchId: $ctx['branch_a_id'],
            actorId: $ctx['acc_user_id'],
            sourceType: 'MANUAL_JOURNAL',
            sourceId: null,
            description: 'Internet bill',
            lines: [
                ['coa_id' => $journalCoaId, 'debit' => 250000.0, 'credit' => 0.0],
                ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0.0, 'credit' => 250000.0],
            ],
            postingDate: Carbon::now(),
        );
    });

    // GET /coa marks it as is_used = true
    $indexRow = collect($this->withHeaders($headers)
        ->getJson('https://app.japra.com/api/finance/coa')
        ->assertStatus(200)
        ->json('data'))
        ->firstWhere('id', $journalCoaId);
    expect($indexRow['is_used'])->toBeTrue();

    // Structural change rejected with 422
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$journalCoaId}", [
            'code' => '6299',
            'name' => 'Beban Internet Kantor',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_USED_RESTRICTED_EDIT');

    // Name-only edit succeeds (even when unchanged code/type are included)
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$journalCoaId}", [
            'code' => '6281',
            'name' => 'Beban Internet & Fiber',
            'account_type' => 'EXPENSE',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.name', 'Beban Internet & Fiber')
        ->assertJsonPath('data.is_used', true);

    // Delete rejected with 422
    $this->withHeaders($headers)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$journalCoaId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_IN_USE');

    // 2. Account linked to Cash/Bank account is also marked is_used and blocked from delete
    $cbCoaId = (string) $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '1115',
            'name' => 'Bank Mandiri Operasional',
            'account_type' => 'ASSET',
        ])->assertStatus(201)->json('data.id');

    $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'coa_id' => $cbCoaId,
            'name' => 'Mandiri Giro',
            'account_type' => 'BANK',
        ])->assertStatus(201);

    $this->withHeaders($headers)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$cbCoaId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_IN_USE');

    // 3. Account referenced in pending opening balance approval item is marked is_used and blocked from delete
    $obCoaId = (string) $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '1188',
            'name' => 'Deposit Sewa',
            'account_type' => 'ASSET',
        ])->assertStatus(201)->json('data.id');

    $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/opening-balances', [
            'branch_id' => $ctx['branch_a_id'],
            'posting_date' => now()->toDateString(),
            'description' => 'Initial Deposit',
            'entries' => [
                ['coa_id' => $obCoaId, 'debit' => 5000000, 'credit' => 0],
            ],
        ])->assertStatus(201);

    $this->withHeaders($headers)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$obCoaId}")
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_IN_USE');
});

it('blocks archived accounts on new manual journals, cash/bank accounts, and opening balances while preserving historical reports', function (): void {
    $ctx = bootstrapCoaLifecycleWorkspace($this, 'archived');
    loginCoaLifecycleUser($this, $ctx['acc_email']);
    $headers = ['Host' => 'app.japra.com', 'X-Branch-Id' => $ctx['branch_a_id']];

    $customAssetId = (string) $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '1119',
            'name' => 'Kas Proyek Lama',
            'account_type' => 'ASSET',
        ])->assertStatus(201)->json('data.id');

    // Post historical transaction BEFORE archiving
    DB::transaction(function () use ($ctx, $customAssetId): void {
        DB::statement("SELECT set_config('app.current_tenant_id', ?, true)", [$ctx['tenant_id']]);
        app(LedgerPostingService::class)->post(
            tenantId: $ctx['tenant_id'],
            branchId: $ctx['branch_a_id'],
            actorId: $ctx['acc_user_id'],
            sourceType: 'MANUAL_JOURNAL',
            sourceId: null,
            description: 'Historical posting before archive',
            lines: [
                ['coa_id' => $customAssetId, 'debit' => 750000.0, 'credit' => 0.0],
                ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0.0, 'credit' => 750000.0],
            ],
            postingDate: Carbon::now(),
        );
    });

    // Archive the account
    $this->withHeaders($headers)
        ->patchJson("https://app.japra.com/api/finance/coa/{$customAssetId}/status", [
            'is_active' => false,
        ])->assertStatus(200);

    // 1. New manual journal rejected (422)
    $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/journals', [
            'branch_id' => $ctx['branch_a_id'],
            'posting_date' => now()->toDateString(),
            'description' => 'Should fail on archived COA',
            'lines' => [
                ['coa_id' => $customAssetId, 'debit' => 100000, 'credit' => 0],
                ['coa_id' => $ctx['coa_1101_id'], 'debit' => 0, 'credit' => 100000],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_INACTIVE');

    // 2. New cash/bank account rejected (422)
    $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $ctx['branch_a_id'],
            'coa_id' => $customAssetId,
            'name' => 'Archived Bank Link',
            'account_type' => 'BANK',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_INACTIVE');

    // 3. New opening balance submission rejected (422)
    $this->withHeaders($headers)
        ->postJson('https://app.japra.com/api/finance/opening-balances', [
            'branch_id' => $ctx['branch_a_id'],
            'posting_date' => now()->toDateString(),
            'description' => 'Archived OB',
            'entries' => [
                ['coa_id' => $customAssetId, 'debit' => 100000, 'credit' => 0],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'COA_ACCOUNT_INACTIVE');

    // 4. Historical Trial Balance report still includes the archived account
    $tbRes = $this->withHeaders($headers)
        ->getJson("https://app.japra.com/api/finance/reports/trial-balance?branch_id={$ctx['branch_a_id']}")
        ->assertStatus(200);

    $tbCodes = collect($tbRes->json('rows'))->pluck('code')->all();
    expect($tbCodes)->toContain('1119');
});

it('enforces RBAC 403, invalid UUID 404, and cross-tenant isolation on CoA lifecycle endpoints', function (): void {
    $ctxA = bootstrapCoaLifecycleWorkspace($this, 'tenanta');
    loginCoaLifecycleUser($this, $ctxA['acc_email']);
    $headersA = ['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxA['branch_a_id']];

    $accountAId = (string) $this->withHeaders($headersA)
        ->postJson('https://app.japra.com/api/finance/coa', [
            'code' => '6301',
            'name' => 'Beban Tenant A',
            'account_type' => 'EXPENSE',
        ])->assertStatus(201)->json('data.id');

    // Invalid UUID route constraint -> 404
    $this->withHeaders($headersA)
        ->patchJson('https://app.japra.com/api/finance/coa/not-a-uuid', ['name' => 'X'])
        ->assertStatus(404);
    $this->withHeaders($headersA)
        ->patchJson('https://app.japra.com/api/finance/coa/not-a-uuid/status', ['is_active' => false])
        ->assertStatus(404);
    $this->withHeaders($headersA)
        ->deleteJson('https://app.japra.com/api/finance/coa/not-a-uuid')
        ->assertStatus(404);

    // RBAC 403: Purchasing user cannot edit, archive, or delete COA
    loginCoaLifecycleUser($this, $ctxA['purchasing_email']);
    $this->withHeaders($headersA)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountAId}", ['name' => 'Unauthorized'])
        ->assertStatus(403);
    $this->withHeaders($headersA)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountAId}/status", ['is_active' => false])
        ->assertStatus(403);
    $this->withHeaders($headersA)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$accountAId}")
        ->assertStatus(403);

    // Cross-tenant isolation: Tenant B's Accountant cannot access Tenant A's COA
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');
    $ctxB = bootstrapCoaLifecycleWorkspace($this, 'tenantb');
    loginCoaLifecycleUser($this, $ctxB['acc_email']);
    $headersB = ['Host' => 'app.japra.com', 'X-Branch-Id' => $ctxB['branch_a_id']];

    $this->withHeaders($headersB)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountAId}", ['name' => 'Cross Tenant'])
        ->assertStatus(404);
    $this->withHeaders($headersB)
        ->patchJson("https://app.japra.com/api/finance/coa/{$accountAId}/status", ['is_active' => false])
        ->assertStatus(404);
    $this->withHeaders($headersB)
        ->deleteJson("https://app.japra.com/api/finance/coa/{$accountAId}")
        ->assertStatus(404);
});
