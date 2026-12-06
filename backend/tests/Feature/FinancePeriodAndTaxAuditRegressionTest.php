<?php

declare(strict_types=1);

use App\Actions\Finance\ManageAccountingPeriodAction;
use App\Actions\Finance\ManageTaxAmendmentAction;
use App\Models\AccountingPeriod;
use App\Models\ApprovalItem;
use App\Models\TaxAmendmentRecord;
use App\Models\Tenant;
use App\Models\User;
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
function bootstrapPeriodTaxAuditWorkspace(mixed $test, string $prefix = 'pta'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'PeriodTax Audit TA',
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT PeriodTax Audit',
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
            'legal_name' => 'PT PeriodTax Audit',
            'display_name' => 'PeriodTax Audit',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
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
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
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

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $host = 'app.japra.com';
    $accEmail = "{$prefix}.acc@example.test";
    $accRes = $test->withHeaders(['Host' => $host])
        ->postJson("https://{$host}/api/workspace/members", [
            'full_name' => 'Accountant JKT',
            'credential_method' => 'EMAIL',
            'email' => $accEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['ACCOUNTANT']],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    $accUserId = (string) $accRes->json('member.id');

    $bmEmail = "{$prefix}.bm@example.test";
    $bmRes = $test->withHeaders(['Host' => $host])
        ->postJson("https://{$host}/api/workspace/members", [
            'full_name' => 'Branch Manager JKT',
            'credential_method' => 'EMAIL',
            'email' => $bmEmail,
            'branch_id' => $branchAId,
            'role_ids' => [$roleIdsByCode['BRANCH_MANAGER']],
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    $bmUserId = (string) $bmRes->json('member.id');

    return [
        'host' => $host,
        'tenant_id' => $tenantId,
        'ta_user_id' => $taUserId,
        'acc_user_id' => $accUserId,
        'acc_email' => $accEmail,
        'bm_user_id' => $bmUserId,
        'bm_email' => $bmEmail,
        'branch_a_id' => $branchAId,
    ];
}

function loginPeriodTaxUser(mixed $test, string $host, string $email): void
{
    $test->withHeaders(['Host' => $host])
        ->postJson("https://{$host}/api/auth/logout");

    $test->withHeaders(['Host' => $host])
        ->postJson("https://{$host}/api/auth/login/email", [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);
}

test('S-10a: requestLock rejects already LOCKED periods and duplicate active PERIOD_LOCK escalations', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's10a');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['bm_email']);

    $openPeriod = $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/periods", [
            'branch_id' => $ctx['branch_a_id'],
            'period_year_month' => '2026-08',
        ])->assertStatus(201);
    $openPeriodId = (string) $openPeriod->json('data.id');

    // First request-lock succeeds and escalates to Tier 2 TA
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$openPeriodId}/request-lock")
        ->assertStatus(200)
        ->assertJsonPath('status', 'ESCALATED');

    // Duplicate request-lock while active approval exists is rejected
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$openPeriodId}/request-lock")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PERIOD_LOCK_ALREADY_PENDING');

    // Lock another period directly as Accountant, then verify request-lock on LOCKED period is rejected
    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    $lockedPeriod = $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/periods", [
            'branch_id' => $ctx['branch_a_id'],
            'period_year_month' => '2026-07',
        ])->assertStatus(201);
    $lockedPeriodId = (string) $lockedPeriod->json('data.id');

    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$lockedPeriodId}/lock")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'LOCKED');

    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$lockedPeriodId}/request-lock")
        ->assertStatus(422)
        ->assertJsonPath('error', 'PERIOD_NOT_LOCKABLE');
});

test('S-10b: requestReopen blocks duplicate pending reopen approvals and openReopenWindow enforces LOCKED status', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's10b');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    $ensured = $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/periods", [
            'branch_id' => $ctx['branch_a_id'],
            'period_year_month' => '2026-06',
        ])->assertStatus(201);
    $periodId = (string) $ensured->json('data.id');

    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$periodId}/lock")
        ->assertStatus(200);

    // First reopen request queues 1 Tier 2 approval item
    $first = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$periodId}/request-reopen", [
        'reason' => 'Late supplier invoice adjustment #1',
    ])->assertStatus(200)
        ->assertJsonPath('compliance_clearance_required', false);

    expect($first->json('approval_item_id'))->not->toBeNull();

    // Second duplicate reopen request while pending must be rejected
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$periodId}/request-reopen", [
        'reason' => 'Parallel reopen attempt to bypass compliance gate',
    ])->assertStatus(422)
        ->assertJsonPath('error', 'PERIOD_REOPEN_ALREADY_PENDING');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    $pendingCount = ApprovalItem::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('subject_type', 'PERIOD_REOPEN')
        ->where('subject_id', $periodId)
        ->count();
    expect($pendingCount)->toBe(1);

    // openReopenWindow() must be idempotent and only transition from LOCKED -> REOPENED_48H once
    /** @var AccountingPeriod $periodModel */
    $periodModel = AccountingPeriod::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($periodId);
    /** @var User $taActor */
    $taActor = User::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($ctx['ta_user_id']);
    /** @var ManageAccountingPeriodAction $action */
    $action = app(ManageAccountingPeriodAction::class);

    $action->openReopenWindow($periodModel, $taActor);
    $afterFirst = $periodModel->fresh();
    expect($afterFirst->status)->toBe('REOPENED_48H');
    expect((int) $afterFirst->reopen_count)->toBe(1);

    // Replay with stale model (still showing LOCKED in memory) must be a no-op
    $action->openReopenWindow($periodModel, $taActor);
    $afterReplay = $periodModel->fresh();
    expect($afterReplay->status)->toBe('REOPENED_48H');
    expect((int) $afterReplay->reopen_count)->toBe(1);
});

test('S-10c: decideComplianceClearance rolls back when requester is missing, audits decisions, and enforces compliance veto', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's10c');
    $host = $ctx['host'];

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);

    /** @var Tenant $tenant */
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    /** @var ManageAccountingPeriodAction $action */
    $action = app(ManageAccountingPeriodAction::class);
    $platformUserId = Uuid::v7()->toRfc4122();

    // Period with no valid requester -> APPROVE must fail cleanly without mutating status to APPROVED/LOCKED
    $orphanPeriod = AccountingPeriod::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_a_id'],
        'period_year_month' => '2026-04',
        'status' => 'PENDING_COMPLIANCE_CLEARANCE',
        'reopen_count' => 2,
        'reopen_reason' => '3rd reopen test',
        'reopen_requested_by' => null,
        'locked_by' => null,
        'compliance_clearance_status' => 'PENDING',
    ]);

    $orphanResult = $action->decideComplianceClearance(
        tenant: $tenant,
        period: $orphanPeriod,
        platformUserId: $platformUserId,
        decision: 'APPROVE',
        notes: 'Should fail cleanly',
    );

    expect($orphanResult['ok'])->toBeFalse();
    expect($orphanResult['error'] ?? null)->toBe('COMPLIANCE_REQUESTER_NOT_FOUND');
    expect($orphanPeriod->fresh()->status)->toBe('PENDING_COMPLIANCE_CLEARANCE');
    expect($orphanPeriod->fresh()->compliance_clearance_status)->toBe('PENDING');

    // Valid requester -> APPROVE transitions to LOCKED + APPROVED, creates approval item, and logs audit event
    $orphanPeriod->forceFill(['reopen_requested_by' => $ctx['acc_user_id']])->save();

    $approvedResult = $action->decideComplianceClearance(
        tenant: $tenant,
        period: $orphanPeriod->fresh(),
        platformUserId: $platformUserId,
        decision: 'APPROVE',
        notes: 'Compliance cleared for 3rd reopen',
    );

    expect($approvedResult['ok'])->toBeTrue();
    expect($approvedResult['approval_item_id'])->not->toBeNull();
    expect($orphanPeriod->fresh()->status)->toBe('LOCKED');
    expect($orphanPeriod->fresh()->compliance_clearance_status)->toBe('APPROVED');

    $approveAudit = DB::table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('event_type', 'PERIOD_REOPEN_COMPLIANCE_DECIDED')
        ->where('target_id', $orphanPeriod->id)
        ->exists();
    expect($approveAudit)->toBeTrue();

    // REJECT vetoes permanently and logs audit event
    $vetoPeriod = AccountingPeriod::create([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_a_id'],
        'period_year_month' => '2026-03',
        'status' => 'PENDING_COMPLIANCE_CLEARANCE',
        'reopen_count' => 2,
        'reopen_reason' => 'Excessive reopen',
        'reopen_requested_by' => $ctx['acc_user_id'],
        'compliance_clearance_status' => 'PENDING',
    ]);

    $rejectResult = $action->decideComplianceClearance(
        tenant: $tenant,
        period: $vetoPeriod,
        platformUserId: $platformUserId,
        decision: 'REJECT',
        notes: 'Vetoed by compliance',
    );

    expect($rejectResult['ok'])->toBeTrue();
    expect($vetoPeriod->fresh()->status)->toBe('REOPEN_REJECTED_BY_COMPLIANCE');

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$vetoPeriod->id}/request-reopen", [
        'reason' => 'Retry after compliance veto',
    ])->assertStatus(422)
        ->assertJsonPath('error', 'REOPEN_REJECTED_BY_COMPLIANCE');
});

test('S-11: GET tax-amendments export-csv is strictly read-only and does not mutate status', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's11');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    $created = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-05',
        'amended_period_ym' => '2026-06',
        'tax_type' => 'PPN',
        'dpp_amount' => 1000000,
        'tax_amount' => 110000,
        'notes' => 'S-11 read-only CSV check',
    ])->assertStatus(201);

    $recordId = (string) $created->json('data.id');
    expect($created->json('data.status'))->toBe('TAX_RETROACTIVE_AMENDMENT_REQUIRED');

    $csvResponse = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->get("https://{$host}/api/finance/tax-amendments/{$recordId}/export")
        ->assertStatus(200);

    $csvBody = $csvResponse->streamedContent();
    expect($csvBody)->toContain('TAX_RETROACTIVE_AMENDMENT_REQUIRED');
    expect($csvBody)->toContain('2026-05');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $reloaded = TaxAmendmentRecord::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($recordId);
    expect($reloaded->status)->toBe('TAX_RETROACTIVE_AMENDMENT_REQUIRED');
});

test('S-12: accounting period and tax amendment endpoints reject out-of-range months and accept 01-12', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's12');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    // Invalid months rejected on periods/ensure
    foreach (['2026-00', '2026-13', '2026-99'] as $invalidYm) {
        $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
            ->postJson("https://{$host}/api/finance/periods", [
                'branch_id' => $ctx['branch_a_id'],
                'period_year_month' => $invalidYm,
            ])->assertStatus(422)
            ->assertJsonValidationErrors(['period_year_month']);
    }

    // Valid months accepted on periods/ensure
    foreach (['2026-01', '2026-12'] as $validYm) {
        $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
            ->postJson("https://{$host}/api/finance/periods", [
                'branch_id' => $ctx['branch_a_id'],
                'period_year_month' => $validYm,
            ])->assertStatus(201);
    }

    // Invalid months rejected on tax-amendments
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-00',
        'amended_period_ym' => '2026-99',
        'tax_type' => 'PPN',
        'dpp_amount' => 500000,
        'tax_amount' => 55000,
    ])->assertStatus(422)
        ->assertJsonValidationErrors(['original_period_ym', 'amended_period_ym']);

    // Valid months accepted on tax-amendments
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-01',
        'amended_period_ym' => '2026-12',
        'tax_type' => 'PPN',
        'dpp_amount' => 500000,
        'tax_amount' => 55000,
    ])->assertStatus(201);
});

it('neutralizes CSV formula injection prefixes on tax amendment CSV export (S-05)', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's05csv');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    $createRes = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-03',
        'amended_period_ym' => '2026-04',
        'tax_type' => 'PPN',
        'dpp_amount' => 1000000,
        'tax_amount' => 110000,
    ])->assertStatus(201);
    $recordId = (string) $createRes->json('data.id');

    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->postJson("https://{$host}/api/finance/tax-amendments/{$recordId}/file", [
        'bpe_number' => '=CMD|\' /C calc\'!A0',
    ])->assertStatus(200);

    $exportRes = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
    ])->get("https://{$host}/api/finance/tax-amendments/{$recordId}/export");

    $exportRes->assertStatus(200);
    $csvContent = $exportRes->streamedContent();
    $lines = array_values(array_filter(preg_split('/\r\n|\r|\n/', trim($csvContent)) ?: []));
    expect(count($lines))->toBe(2);

    $row = str_getcsv($lines[1]);
    $bpeCell = (string) ($row[8] ?? '');
    expect($bpeCell)->toStartWith("'=CMD");
});

it('blocks non-Accountant Branch Manager from direct period lock when branch has an active Accountant (S-04)', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 's04plk');
    $host = $ctx['host'];

    // Branch A has both active ACCOUNTANT and BRANCH_MANAGER
    loginPeriodTaxUser($this, $host, $ctx['bm_email']);

    $periodRes = $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/periods", [
            'branch_id' => $ctx['branch_a_id'],
            'period_year_month' => '2026-09',
        ])->assertStatus(201);
    $periodId = (string) $periodRes->json('data.id');

    // Non-Accountant BM cannot lock directly when an active Accountant exists in the branch
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$periodId}/lock")
        ->assertStatus(403)
        ->assertJsonPath('error', 'ACCOUNTANT_REQUIRED');

    // Active Branch Accountant can still lock directly
    loginPeriodTaxUser($this, $host, $ctx['acc_email']);
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/periods/{$periodId}/lock")
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'LOCKED');
});

it('enforces whereUuid 404, tenant-scoped pos_order_id exists validation, and idempotency on period/tax routes (W2.4a)', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 'w24apt');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    // 1. Invalid UUIDs on period & tax routes return 404 (not 500)
    $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/periods/not-a-uuid/lock")
        ->assertStatus(404);

    $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->postJson("https://{$host}/api/finance/tax-amendments/not-a-uuid/file", [
            'bpe_number' => 'BPE-001',
        ])->assertStatus(404);

    $this->withHeaders(['Host' => $host, 'X-Branch-Id' => $ctx['branch_a_id']])
        ->get("https://{$host}/api/finance/tax-amendments/not-a-uuid/export")
        ->assertStatus(404);

    // 2. Non-existent pos_order_id rejected with 422
    $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'pos_order_id' => Uuid::v7()->toRfc4122(),
        'original_period_ym' => '2026-05',
        'tax_type' => 'PPN',
        'dpp_amount' => 100000,
        'tax_amount' => 11000,
    ])->assertStatus(422)
        ->assertJsonValidationErrors(['pos_order_id']);

    // 3. Idempotency middleware active on POST /api/finance/tax-amendments
    $idemKey = Uuid::v7()->toRfc4122();
    $payload = [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-05',
        'amended_period_ym' => '2026-06',
        'tax_type' => 'PPN',
        'dpp_amount' => 250000,
        'tax_amount' => 27500,
        'notes' => 'Idempotent tax amendment test',
    ];

    $first = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => $idemKey,
    ])->postJson("https://{$host}/api/finance/tax-amendments", $payload)
        ->assertStatus(201);

    $replay = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => $idemKey,
    ])->postJson("https://{$host}/api/finance/tax-amendments", $payload)
        ->assertStatus(201)
        ->assertHeader('X-Idempotency-Replay', 'true');

    expect($replay->json('data.id'))->toBe($first->json('data.id'));

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $count = TaxAmendmentRecord::query()
        ->where('tenant_id', $ctx['tenant_id'])
        ->count();
    expect($count)->toBe(1);
});

test('L-07: fileAmendment locks against stale double-filing and ensurePeriod is concurrency-safe', function (): void {
    $ctx = bootstrapPeriodTaxAuditWorkspace($this, 'l07pt');
    $host = $ctx['host'];

    loginPeriodTaxUser($this, $host, $ctx['acc_email']);

    $created = $this->withHeaders([
        'Host' => $host,
        'X-Branch-Id' => $ctx['branch_a_id'],
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://{$host}/api/finance/tax-amendments", [
        'branch_id' => $ctx['branch_a_id'],
        'original_period_ym' => '2026-05',
        'amended_period_ym' => '2026-06',
        'tax_type' => 'PPN',
        'dpp_amount' => 500000,
        'tax_amount' => 55000,
        'notes' => 'L-07 stale lock test',
    ])->assertStatus(201);
    $recordId = (string) $created->json('data.id');

    DB::statement("SELECT set_config('app.current_tenant_id', ?, false)", [$ctx['tenant_id']]);
    $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
    $actor = User::query()->findOrFail($ctx['acc_user_id']);
    $staleSnap1 = TaxAmendmentRecord::query()->findOrFail($recordId);
    $staleSnap2 = TaxAmendmentRecord::query()->findOrFail($recordId);

    $taxAction = app(ManageTaxAmendmentAction::class);
    $first = $taxAction->fileAmendment($tenant, $actor, $staleSnap1, ['bpe_number' => 'BPE-L07-001']);
    expect($first['ok'])->toBeTrue();

    // Stale snapshot (still showing unfiled in memory) must be blocked by lockForUpdate() re-check
    $second = $taxAction->fileAmendment($tenant, $actor, $staleSnap2, ['bpe_number' => 'BPE-L07-002']);
    expect($second['ok'])->toBeFalse()
        ->and($second['status'])->toBe(422)
        ->and($second['error'])->toBe('ALREADY_FILED');
    expect($staleSnap1->fresh()->bpe_number)->toBe('BPE-L07-001');

    // ensurePeriod must be idempotent/concurrency-safe across repeated calls
    $periodAction = app(ManageAccountingPeriodAction::class);
    $p1 = $periodAction->ensurePeriod($ctx['tenant_id'], $ctx['branch_a_id'], '2026-09');
    $p2 = $periodAction->ensurePeriod($ctx['tenant_id'], $ctx['branch_a_id'], '2026-09');
    expect($p2->id)->toBe($p1->id);
});
