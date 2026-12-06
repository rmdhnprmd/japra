<?php

declare(strict_types=1);

use App\Actions\Onboarding\PurgeSampleDataAction;
use App\Models\Tenant;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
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
 * @return array<string, string>
 */
function bootstrapAssetsWorkspace(
    mixed $test,
    string $prefix = 's8a',
    string $tier = 'BUSINESS',
    string $status = 'ACTIVE',
    bool $includeAssetsModule = true,
    bool $withBranchB = true,
): array {
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Admin '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Logistik',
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
            'legal_name' => 'PT '.$prefix.' Logistik',
            'display_name' => $prefix.' Logistik',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Operations BU',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);
    $unitId = (string) $step2->json('business_unit.id');

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Gudang Pusat JKT',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchAId = (string) $step3->json('branch.id');

    $activeModules = $includeAssetsModule ? ['ASSET_MAINTENANCE'] : [];
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => $activeModules,
            'active_roles' => ['BRANCH_MANAGER', 'WAREHOUSE_STAFF', 'ACCOUNTANT'],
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

    $branchBId = '';
    if ($withBranchB) {
        $branchBRes = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/branches', [
                'business_unit_id' => $unitId,
                'name' => 'Cabang Bandung Solo',
                'code' => 'BDG-02',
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

    $whEmail = "{$prefix}.wh@example.test";
    $bmEmail = "{$prefix}.bm@example.test";
    $accEmail = "{$prefix}.acc@example.test";
    $soloBmEmail = "{$prefix}.solobm@example.test";

    $whId = $createMember('Staf Gudang A', $whEmail, 'WAREHOUSE_STAFF', $branchAId);
    $bmId = $createMember('Manager Cabang A', $bmEmail, 'BRANCH_MANAGER', $branchAId);
    $accId = $createMember('Akuntan Cabang A', $accEmail, 'ACCOUNTANT', $branchAId);
    $soloBmId = $withBranchB ? $createMember('Solo BM Branch B', $soloBmEmail, 'BRANCH_MANAGER', $branchBId) : '';

    return compact(
        'tenantId',
        'unitId',
        'branchAId',
        'branchBId',
        'taUserId',
        'taMfaSecret',
        'whId',
        'bmId',
        'accId',
        'soloBmId',
        'taEmail',
        'whEmail',
        'bmEmail',
        'accEmail',
        'soloBmEmail',
    );
}

function loginAsAssetUser(mixed $test, string $email, ?string $mfaSecret = null): void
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

it('gates ASSET_MAINTENANCE on BASIC with MODULE_NOT_IN_PLAN and unlocks on TRIAL, BUSINESS, or entitlement', function (): void {
    $env = bootstrapAssetsWorkspace($this, 'agate', 'BASIC', 'ACTIVE', false, false);

    loginAsAssetUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/assets')
        ->assertStatus(403)
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN');

    $moduleId = DB::connection('pgsql_super_admin')
        ->table('platform_modules')
        ->where('code', 'ASSET_MAINTENANCE')
        ->value('id');
    expect($moduleId)->not->toBeNull();

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'module_code' => 'ASSET_MAINTENANCE',
        'is_enabled' => true,
        'source' => 'ADDON_SUBSCRIPTION',
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/assets')
        ->assertStatus(200)
        ->assertJsonStructure(['summary', 'assets', 'maintenance_schedules', 'maintenance_tickets', 'depreciation_runs', 'disposals']);

    $trial = bootstrapAssetsWorkspace($this, 'atrial', 'TRIAL', 'TRIAL', true, false);
    loginAsAssetUser($this, $trial['whEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/assets')
        ->assertStatus(200);
});

it('enforces PostgreSQL FORCE RLS tenant isolation and BRANCH_CONTEXT_MISMATCH', function (): void {
    $tenantA = bootstrapAssetsWorkspace($this, 'arlsa', 'BUSINESS', 'ACTIVE', true);
    $tenantB = bootstrapAssetsWorkspace($this, 'arlsb', 'BUSINESS', 'ACTIVE', true, false);

    loginAsAssetUser($this, $tenantA['whEmail']);
    $createRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $tenantA['branchAId'],
        'name' => 'Rack Pallet Heavy Duty',
        'category' => 'EQUIPMENT',
        'acquisition_date' => '2026-10-01',
        'acquisition_cost' => 12000000,
        'useful_life_months' => 48,
        'funding_coa_code' => '1102',
    ]);
    $createRes->assertStatus(201);
    $assetAId = (string) $createRes->json('asset.id');

    // Cross-branch request blocked by BRANCH_CONTEXT_MISMATCH
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Branch-Id' => $tenantA['branchBId'],
    ])->getJson('https://app.japra.com/api/assets')
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    loginAsAssetUser($this, $tenantA['soloBmEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$assetAId}")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    // FORCE RLS isolation via pgsql_write (app_runtime)
    $rowsVisibleToB = RlsAndSodTestHarness::runAsRole(
        'pgsql_write',
        $tenantB['tenantId'],
        static fn ($conn): int => $conn->table('fixed_assets')->where('id', $assetAId)->count(),
    );
    expect($rowsVisibleToB)->toBe(0);

    loginAsAssetUser($this, $tenantB['whEmail']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$assetAId}")
        ->assertStatus(404)
        ->assertJsonPath('error', 'ASSET_NOT_FOUND');
});

it('runs full lifecycle: register -> activate -> maintenance -> depreciation (idempotent & period lock) -> tiered disposal -> purge', function (): void {
    $env = bootstrapAssetsWorkspace($this, 'aful', 'BUSINESS', 'ACTIVE', true);

    // 1. Warehouse Staff registers Asset 1 (24,000,000 / 48m = 500,000/month) in ASSET_REGISTERED -> scan Tag -> activate IN_SERVICE
    loginAsAssetUser($this, $env['whEmail']);
    $asset1Res = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchAId'],
        'name' => 'Forklift Elektrik Toyota 2.5T',
        'category' => 'MACHINERY',
        'location_label' => 'Warehouse Bay 1',
        'acquisition_date' => '2026-10-01',
        'acquisition_cost' => 24000000,
        'salvage_value' => 0,
        'useful_life_months' => 48,
        'activate_immediately' => false,
        'funding_coa_code' => '1102',
    ]);
    $asset1Res->assertStatus(201)
        ->assertJsonPath('asset.status', 'ASSET_REGISTERED')
        ->assertJsonPath('asset.monthly_depreciation_estimate', 500000);

    $asset1Id = (string) $asset1Res->json('asset.id');
    $asset1Tag = (string) $asset1Res->json('asset.asset_tag');
    $acqJeId = (string) $asset1Res->json('asset.acquisition_journal_entry_id');
    expect($acqJeId)->not->toBe('');

    // Verify balanced acquisition GL journal (1501 Dr 24M / 1102 Cr 24M)
    $acqLines = DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->where('journal_entry_id', $acqJeId)
        ->selectRaw('COALESCE(SUM(debit),0) as total_debit, COALESCE(SUM(credit),0) as total_credit')
        ->first();
    expect((float) $acqLines->total_debit)->toBe(24000000.0)
        ->and((float) $acqLines->total_credit)->toBe(24000000.0);

    // Scan by tag & fetch QR tag payload
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/scan/{$asset1Tag}")
        ->assertStatus(200)
        ->assertJsonPath('asset.id', $asset1Id);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$asset1Id}/activate", [
        'in_service_date' => '2026-10-02',
    ])->assertStatus(200)->assertJsonPath('asset.status', 'IN_SERVICE');

    // 2. Maintenance Schedule & Ticket (<= Limit BM vs > Limit TA)
    $schedRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/maintenance/schedules', [
        'asset_id' => $asset1Id,
        'title' => 'Quarterly Battery & Hydraulic Check',
        'maintenance_type' => 'PREVENTIVE',
        'interval_days' => 90,
        'next_due_date' => '2026-10-15',
        'estimated_cost' => 1500000,
    ]);
    $schedRes->assertStatus(201);
    $schedId = (string) $schedRes->json('schedule.id');

    $ticketRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/maintenance/tickets', [
        'asset_id' => $asset1Id,
        'schedule_id' => $schedId,
        'title' => 'Hydraulic Hose Service',
        'maintenance_type' => 'PREVENTIVE',
        'scheduled_date' => '2026-10-15',
        'vendor_name' => 'PT Mekanik Handal',
        'estimated_cost' => 1500000,
        'settlement_coa_code' => '2101',
    ]);
    $ticketRes->assertStatus(201)->assertJsonPath('ticket.status', 'SCHEDULED');
    $ticketId = (string) $ticketRes->json('ticket.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$asset1Id}")
        ->assertStatus(200)
        ->assertJsonPath('asset.status', 'MAINTENANCE_SCHEDULED');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$ticketId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('ticket.status', 'PENDING_APPROVAL')
        ->assertJsonPath('tier_level', 1);

    // Self-approval guard: maker Warehouse Staff cannot approve own ticket
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$ticketId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(403);

    // BM approves Tier 1 ticket (<= Limit)
    loginAsAssetUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$ticketId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('ticket.status', 'APPROVED');

    // Warehouse Staff completes ticket -> GL 6302 / 2101 posted & asset restores to IN_SERVICE
    loginAsAssetUser($this, $env['whEmail']);
    $completeRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$ticketId}/complete", [
        'actual_cost' => 1500000,
        'completed_date' => '2026-10-16',
        'settlement_coa_code' => '2101',
    ]);
    $completeRes->assertStatus(200)->assertJsonPath('ticket.status', 'COMPLETED');
    $maintJeId = (string) $completeRes->json('ticket.journal_entry_id');
    expect($maintJeId)->not->toBe('');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$asset1Id}")
        ->assertStatus(200)
        ->assertJsonPath('asset.status', 'IN_SERVICE');

    // High-cost ticket (> Limit 10M) escalates to TA Tier 2
    $highTicketId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/maintenance/tickets', [
        'asset_id' => $asset1Id,
        'title' => 'Full Battery Cell Overhaul',
        'maintenance_type' => 'CORRECTIVE',
        'scheduled_date' => '2026-10-18',
        'estimated_cost' => 15000000,
    ])->assertStatus(201)->json('ticket.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$highTicketId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('tier_level', 2)
        ->assertJsonPath('rule_code', 'MANAGER_LIMIT_EXCEEDED');

    loginAsAssetUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$highTicketId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(403);

    loginAsAssetUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$highTicketId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('ticket.status', 'APPROVED');

    // Close high-cost ticket (actual_cost 0 override/cancel or cancel so asset ready for clean test)
    loginAsAssetUser($this, $env['whEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/maintenance/tickets/{$highTicketId}/cancel")
        ->assertStatus(200)
        ->assertJsonPath('ticket.status', 'CANCELLED');

    // 3. Monthly Straight-Line Depreciation (2026-10)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/assets/depreciation/preview?period_year_month=2026-10')
        ->assertStatus(200)
        ->assertJsonPath('asset_count', 1)
        ->assertJsonPath('total_depreciation_amount', 500000);

    // Warehouse Staff creates DRAFT, blocked from verifying
    $depRunId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/depreciation/runs', [
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-10',
        'posting_date' => '2026-10-31',
        'verify_immediately' => false,
    ])->assertStatus(201)->json('run.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/depreciation/runs/{$depRunId}/verify")
        ->assertStatus(403)
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    // Accountant verifies & posts monthly depreciation -> journal 6301 / 1502 & asset status DEPRECIATED
    loginAsAssetUser($this, $env['accEmail']);
    $verifyDepRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/depreciation/runs/{$depRunId}/verify");
    $verifyDepRes->assertStatus(200)
        ->assertJsonPath('run.status', 'VERIFIED_POSTED')
        ->assertJsonPath('run.total_depreciation_amount', 500000);

    $depJeId = (string) $verifyDepRes->json('run.journal_entry_id');
    expect($depJeId)->not->toBe('');
    $depLines = DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->where('journal_entry_id', $depJeId)
        ->selectRaw('COALESCE(SUM(debit),0) as total_debit, COALESCE(SUM(credit),0) as total_credit')
        ->first();
    expect((float) $depLines->total_debit)->toBe(500000.0)
        ->and((float) $depLines->total_credit)->toBe(500000.0);

    // Double-depreciation block in same period 2026-10
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/depreciation/runs', [
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-10',
        'posting_date' => '2026-10-31',
        'verify_immediately' => true,
    ])->assertStatus(409)->assertJsonPath('error', 'DEPRECIATION_ALREADY_POSTED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/assets/{$asset1Id}")
        ->assertStatus(200)
        ->assertJsonPath('asset.status', 'DEPRECIATED')
        ->assertJsonPath('asset.accumulated_depreciation', 500000)
        ->assertJsonPath('asset.net_book_value', 23500000);

    // Period Lock test: lock 2026-09 and attempt depreciation posting on locked period
    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-09',
        'status' => 'LOCKED',
        'locked_by' => $env['taUserId'],
        'locked_at' => now(),
    ]);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/depreciation/runs', [
        'branch_id' => $env['branchAId'],
        'period_year_month' => '2026-09',
        'posting_date' => '2026-09-30',
        'verify_immediately' => true,
    ])->assertStatus(403)->assertJsonPath('rule_code', 'PERIOD_LOCKED');

    // 4. Multi-Stage Disposal (Low NBV SOLD w/ Gain approved by BM vs High NBV SCRAPPED escalated to TA)
    loginAsAssetUser($this, $env['whEmail']);
    $lowAssetId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchAId'],
        'name' => 'Scanner Zebra Wireless',
        'category' => 'IT_HARDWARE',
        'acquisition_date' => '2026-10-05',
        'acquisition_cost' => 8000000,
        'useful_life_months' => 36,
        'activate_immediately' => true,
    ])->assertStatus(201)->json('asset.id');

    $lowDispId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$lowAssetId}/dispose", [
        'disposal_reason' => 'SOLD',
        'disposal_date' => '2026-10-25',
        'disposal_proceeds' => 9500000,
        'settlement_coa_code' => '1102',
    ])->assertStatus(201)->assertJsonPath('disposal.status', 'DRAFT')->json('disposal.id');

    // Accountant verifies book value & auto-submits -> Tier 1 (NBV 8M <= Limit 10M)
    loginAsAssetUser($this, $env['accEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$lowDispId}/verify-book-value", [
        'verification_notes' => 'NBV 8,000,000 verified against GL 1501.',
    ])->assertStatus(200)
        ->assertJsonPath('disposal.status', 'PENDING_APPROVAL')
        ->assertJsonPath('tier_level', 1);

    // BM approves Tier 1 SOLD disposal -> Gain 1.5M balanced journal & asset DISPOSED
    loginAsAssetUser($this, $env['bmEmail']);
    $lowDecideRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$lowDispId}/decide", [
        'decision' => 'APPROVE',
    ]);
    $lowDecideRes->assertStatus(200)
        ->assertJsonPath('disposal.status', 'APPROVED')
        ->assertJsonPath('disposal.gain_loss_amount', 1500000);

    $lowJeId = (string) $lowDecideRes->json('disposal.journal_entry_id');
    $lowJeSum = DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->where('journal_entry_id', $lowJeId)
        ->selectRaw('COALESCE(SUM(debit),0) as total_debit, COALESCE(SUM(credit),0) as total_credit')
        ->first();
    expect((float) $lowJeSum->total_debit)->toBe(9500000.0)
        ->and((float) $lowJeSum->total_credit)->toBe(9500000.0);

    // Self-approval / BM-maker escalation guard on Disposal: BM requests disposal -> Acc verifies -> routes Tier 2 & blocks BM self-approval
    loginAsAssetUser($this, $env['bmEmail']);
    $bmAssetId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchAId'],
        'name' => 'BM Desktop Printer',
        'acquisition_date' => '2026-10-05',
        'acquisition_cost' => 3000000,
        'useful_life_months' => 24,
        'activate_immediately' => true,
    ])->assertStatus(201)->json('asset.id');

    $bmDispId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$bmAssetId}/dispose", [
        'disposal_reason' => 'SCRAPPED',
        'disposal_date' => '2026-10-28',
    ])->assertStatus(201)->json('disposal.id');

    loginAsAssetUser($this, $env['accEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$bmDispId}/verify-book-value")
        ->assertStatus(200)
        ->assertJsonPath('tier_level', 2)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    loginAsAssetUser($this, $env['bmEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$bmDispId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(403)
        ->assertJsonPath('error', 'ESCALATED_TO_TENANT_ADMIN');

    loginAsAssetUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$bmDispId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('disposal.status', 'APPROVED');

    // Direct SOD_SELF_APPROVAL check when requester tries to verify book value on their own disposal
    $whRoleId = DB::connection('pgsql_super_admin')->table('roles')->where('tenant_id', $env['tenantId'])->where('code', 'WAREHOUSE_STAFF')->value('id');
    DB::connection('pgsql_super_admin')->table('role_user')->insertOrIgnore([
        'tenant_id' => $env['tenantId'],
        'user_id' => $env['accId'],
        'role_id' => $whRoleId,
    ]);
    loginAsAssetUser($this, $env['accEmail']);
    $selfAssetId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchAId'],
        'name' => 'Self Check Meter',
        'acquisition_date' => '2026-10-05',
        'acquisition_cost' => 2000000,
        'useful_life_months' => 12,
        'activate_immediately' => true,
    ])->assertStatus(201)->json('asset.id');

    $selfDispId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$selfAssetId}/dispose", [
        'disposal_reason' => 'SCRAPPED',
        'disposal_date' => '2026-10-28',
    ])->assertStatus(201)->json('disposal.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$selfDispId}/verify-book-value")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // High-value asset disposal (NBV 23.5M > Limit 10M) -> Tier 2 TA escalation
    loginAsAssetUser($this, $env['whEmail']);
    $highDispId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$asset1Id}/dispose", [
        'disposal_reason' => 'SCRAPPED',
        'disposal_date' => '2026-10-28',
    ])->assertStatus(201)->json('disposal.id');

    loginAsAssetUser($this, $env['accEmail']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$highDispId}/verify-book-value")
        ->assertStatus(200)
        ->assertJsonPath('tier_level', 2)
        ->assertJsonPath('rule_code', 'MANAGER_LIMIT_EXCEEDED');

    loginAsAssetUser($this, $env['taEmail'], $env['taMfaSecret']);
    $highDecideRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$highDispId}/decide", [
        'decision' => 'APPROVE',
    ]);
    $highDecideRes->assertStatus(200)
        ->assertJsonPath('disposal.status', 'APPROVED')
        ->assertJsonPath('disposal.book_value_at_disposal', 23500000);

    $highJeSum = DB::connection('pgsql_super_admin')->table('journal_entry_lines')
        ->where('journal_entry_id', (string) $highDecideRes->json('disposal.journal_entry_id'))
        ->selectRaw('COALESCE(SUM(debit),0) as total_debit, COALESCE(SUM(credit),0) as total_credit')
        ->first();
    expect((float) $highJeSum->total_debit)->toBe(24000000.0)
        ->and((float) $highJeSum->total_credit)->toBe(24000000.0);

    // 5. 0-Accountant Branch B Escalation (SOD_NO_INDEPENDENT_CHECKER)
    loginAsAssetUser($this, $env['soloBmEmail']);
    $assetBId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets', [
        'branch_id' => $env['branchBId'],
        'name' => 'Cold Storage Chiller B',
        'acquisition_date' => '2026-10-01',
        'acquisition_cost' => 6000000,
        'useful_life_months' => 12,
        'activate_immediately' => true,
    ])->assertStatus(201)->json('asset.id');

    $depBId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/api/assets/depreciation/runs', [
        'branch_id' => $env['branchBId'],
        'period_year_month' => '2026-10',
        'posting_date' => '2026-10-31',
        'verify_immediately' => false,
    ])->assertStatus(201)->json('run.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/depreciation/runs/{$depBId}/verify")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/depreciation/runs/{$depBId}/escalate")
        ->assertStatus(200)
        ->assertJsonPath('run.status', 'PENDING_APPROVAL')
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    // Branch B disposal escalation when 0 accountants
    $dispBId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/{$assetBId}/dispose", [
        'disposal_reason' => 'LOST',
        'disposal_date' => '2026-10-29',
    ])->assertStatus(201)->json('disposal.id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$dispBId}/verify-book-value")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$dispBId}/submit")
        ->assertStatus(200)
        ->assertJsonPath('rule_code', 'SOD_NO_INDEPENDENT_CHECKER');

    loginAsAssetUser($this, $env['taEmail'], $env['taMfaSecret']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/depreciation/runs/{$depBId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('run.status', 'VERIFIED_POSTED');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Idempotency-Key' => Uuid::v7()->toRfc4122(),
    ])->postJson("https://app.japra.com/api/assets/disposals/{$dispBId}/decide", [
        'decision' => 'APPROVE',
    ])->assertStatus(200)->assertJsonPath('disposal.status', 'APPROVED');

    // 6. Seed sample rows across all 6 asset tables and verify PurgeSampleDataAction removes them cleanly
    $sampleAssetId = Uuid::v7()->toRfc4122();
    $sampleRunId = Uuid::v7()->toRfc4122();
    $sampleSchedId = Uuid::v7()->toRfc4122();

    DB::connection('pgsql_super_admin')->table('fixed_assets')->insert([
        'id' => $sampleAssetId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'asset_code' => 'SMP-AST-01',
        'asset_tag' => 'SMP-TAG-01',
        'name' => 'Sample Demo Asset',
        'acquisition_date' => '2026-10-01',
        'acquisition_cost' => 1000000,
        'useful_life_months' => 12,
        'net_book_value' => 1000000,
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('asset_maintenance_schedules')->insert([
        'id' => $sampleSchedId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'asset_id' => $sampleAssetId,
        'schedule_code' => 'SMP-SCH-01',
        'title' => 'Sample Schedule',
        'interval_days' => 30,
        'next_due_date' => '2026-11-01',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('asset_maintenance_tickets')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'asset_id' => $sampleAssetId,
        'schedule_id' => $sampleSchedId,
        'ticket_number' => 'SMP-MNT-01',
        'title' => 'Sample Ticket',
        'scheduled_date' => '2026-10-20',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('asset_depreciation_runs')->insert([
        'id' => $sampleRunId,
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'run_number' => 'SMP-DEP-01',
        'period_year_month' => '2026-11',
        'posting_date' => '2026-11-30',
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('asset_depreciation_lines')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'run_id' => $sampleRunId,
        'asset_id' => $sampleAssetId,
        'period_year_month' => '2026-11',
        'depreciation_amount' => 100000,
        'is_sample_data' => true,
    ]);
    DB::connection('pgsql_super_admin')->table('asset_disposals')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenantId'],
        'branch_id' => $env['branchAId'],
        'asset_id' => $sampleAssetId,
        'disposal_number' => 'SMP-DSP-01',
        'disposal_reason' => 'SCRAPPED',
        'disposal_date' => '2026-11-15',
        'is_sample_data' => true,
    ]);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $env['tenantId'])
        ->update(['status' => 'TRIAL', 'has_sample_data' => true]);

    $tenant = Tenant::on('pgsql_super_admin')->findOrFail($env['tenantId']);
    $purgeRes = app(PurgeSampleDataAction::class)->execute($tenant);
    expect($purgeRes['http_status'])->toBe(200);

    expect(DB::connection('pgsql_super_admin')->table('fixed_assets')->where('id', $sampleAssetId)->exists())->toBeFalse()
        ->and(DB::connection('pgsql_super_admin')->table('asset_disposals')->where('asset_id', $sampleAssetId)->exists())->toBeFalse()
        ->and(DB::connection('pgsql_super_admin')->table('asset_depreciation_lines')->where('run_id', $sampleRunId)->exists())->toBeFalse()
        ->and(DB::connection('pgsql_super_admin')->table('fixed_assets')->where('id', $asset1Id)->exists())->toBeTrue();
});
