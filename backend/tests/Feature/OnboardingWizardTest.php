<?php

declare(strict_types=1);

use App\Services\SecurityAuditLogger;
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

function signupAndAuthenticateTrialAdmin(mixed $test, string $email, string $company): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Owner '.$company,
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => $company,
        ]);

    $signup->assertStatus(201);

    $exchange = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ]);
    $exchange->assertStatus(200);

    return [
        'tenant_id' => (string) $signup->json('tenant.id'),
        'user_id' => (string) $signup->json('user.id'),
    ];
}

it('completes the full 7-step PT STRICT onboarding wizard and enforces Hard Cap = 5x Manager Limit and SoD role blocks', function (): void {
    ['tenant_id' => $tenantId] = signupAndAuthenticateTrialAdmin($this, 'director@ptmanufaktur.co.id', 'PT Manufaktur Jaya');

    // Step 1: PT locks STRICT even if LIGHT is requested, requires auditor_email != TA email, encrypts NPWP
    $badAuditor = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'LIGHT',
            'legal_name' => 'PT Manufaktur Jaya Tbk',
            'display_name' => 'Manufaktur Jaya',
            'slug' => 'pt-manufaktur-jaya',
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '654321',
            'auditor_email' => 'director@ptmanufaktur.co.id',
        ]);
    $badAuditor->assertStatus(422)->assertJsonPath('code', 'AUDITOR_EMAIL_MUST_DIFFER');

    $step1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'LIGHT', // Server MUST force STRICT for PT
            'legal_name' => 'PT Manufaktur Jaya Tbk',
            'display_name' => 'Manufaktur Jaya',
            'slug' => 'pt-manufaktur-jaya',
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '654321',
            'auditor_email' => 'auditor.kap@eksternal.co.id',
            'npwp' => '01.234.567.8-901.000',
        ]);

    $step1->assertStatus(200)
        ->assertJsonPath('entity_type', 'PT')
        ->assertJsonPath('sod_profile', 'STRICT')
        ->assertJsonPath('total_steps', 7)
        ->assertJsonPath('next_step', 2);

    // Step 2: Business Unit (MANUFACTURING)
    $step2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Divisi Pabrik Cikarang',
            'unit_type' => 'MANUFACTURING',
        ]);
    $step2->assertStatus(200)
        ->assertJsonPath('business_unit.unit_type', 'MANUFACTURING')
        ->assertJsonPath('next_step', 3);

    // Step 3: First Branch + Sample Data Toggle
    $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Pabrik Utama Cikarang',
            'code' => 'BR-001',
            'address' => 'Kawasan Industri Jababeka',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => true,
        ]);
    $step3->assertStatus(200)
        ->assertJsonPath('has_sample_data', true)
        ->assertJsonPath('next_step', 4);

    // Step 4: Confirm Modules & Roles -> moves to Step 5 (NOT skipped for PT)
    $step4 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'enabled_addons' => ['MANUFACTURING_BOM_WO', 'ASSET_MAINTENANCE'],
        ]);
    $step4->assertStatus(200)
        ->assertJsonPath('auto_skipped_step_5', false)
        ->assertJsonPath('next_step', 5);

    // Step 5: Manager Limit preset + custom PO override (Hard Cap = 5 x Manager Limit)
    $step5 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', [
            'preset' => 'CONSERVATIVE',
            'branch_sla_business_days' => 1,
            'ta_sla_business_days' => 2,
            'overrides' => [
                ['transaction_type' => 'PURCHASE_ORDER', 'manager_limit' => 8000000],
            ],
        ]);
    $step5->assertStatus(200)->assertJsonPath('next_step', 6);

    $poRule = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('approval_rules')->where('transaction_type', 'PURCHASE_ORDER')->first());
    $billRule = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('approval_rules')->where('transaction_type', 'SUPPLIER_BILL')->first());
    expect($poRule->manager_limit)->toBe('8000000.0000')
        ->and($poRule->hard_cap)->toBe('40000000.0000')
        ->and($billRule->manager_limit)->toBe('5000000.0000')
        ->and($billRule->hard_cap)->toBe('25000000.0000');

    // Step 6: STRICT SoD blocks BRANCH_MANAGER + CASHIER combination
    $blockedCombo = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', [
            'invites' => [[
                'full_name' => 'Rudi Conflict',
                'auth_mode' => 'email',
                'email' => 'rudi@ptmanufaktur.co.id',
                'roles' => ['BRANCH_MANAGER', 'CASHIER'],
            ]],
        ]);
    $blockedCombo->assertStatus(422)->assertJsonPath('code', 'SOD_ROLE_COMBINATION_BLOCKED');

    // Valid Step 6 invite: Emailed Branch Manager + Non-email Staff ID Cashier
    $step6 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', [
            'invites' => [
                [
                    'full_name' => 'Rina Manager',
                    'auth_mode' => 'email',
                    'email' => 'rina.bm@ptmanufaktur.co.id',
                    'roles' => ['BRANCH_MANAGER'],
                ],
                [
                    'full_name' => 'Dedi Kasir',
                    'auth_mode' => 'staff_id',
                    'staff_id' => 'KASIR-01',
                    'pos_pin' => '112233',
                    'roles' => ['CASHIER'],
                ],
            ],
        ]);
    $step6->assertStatus(200)
        ->assertJsonCount(2, 'created_staff')
        ->assertJsonPath('next_step', 7);

    // Step 7: Launch Workspace
    $launch = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch');
    $launch->assertStatus(200)
        ->assertJsonPath('status', 'workspace_launched')
        ->assertJsonPath('destination_path', '/dashboard');

    $state = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/onboarding/state');
    $state->assertStatus(200)
        ->assertJsonPath('completed', true)
        ->assertJsonPath('total_steps', 7);
});

it('auto-skips Step 5 on 6-step UMKM Light 1-Approver onboarding and purges ONLY is_sample_data = true rows via app_compliance_worker', function (): void {
    ['tenant_id' => $tenantId, 'user_id' => $userId] = signupAndAuthenticateTrialAdmin($this, 'owner@warungkopi.id', 'Warung Kopi Kita');

    // Step 1: UMKM + Light 1-Approver Fast Setup -> 6 steps
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'UMKM',
            'sod_profile' => 'LIGHT',
            'is_single_approver_mode' => true,
            'legal_name' => 'Warung Kopi Kita',
            'display_name' => 'Kopi Kita',
            'slug' => 'warung-kopi-kita',
            'default_timezone' => 'Asia/Makassar',
            'online_pin' => '123456',
        ])
        ->assertStatus(200)
        ->assertJsonPath('total_steps', 6)
        ->assertJsonPath('is_single_approver_mode', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Ritel Kopi',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $step3 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Outlet Makassar',
            'code' => 'MKS-01',
            'timezone' => 'Asia/Makassar',
            'load_sample_data' => true,
        ]);
    $step3->assertStatus(200)->assertJsonPath('has_sample_data', true);
    $branchId = (string) $step3->json('branch.id');

    // Step 4 MUST auto-skip Step 5 -> next_step = 6 & prepopulate Rp 10M / Rp 50M approval rules
    $step4 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'enabled_addons' => ['POS', 'CRM'],
        ]);
    $step4->assertStatus(200)
        ->assertJsonPath('auto_skipped_step_5', true)
        ->assertJsonPath('next_step', 6);

    $defaultRule = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('approval_rules')->where('transaction_type', 'PURCHASE_ORDER')->first());
    expect($defaultRule)->not->toBeNull()
        ->and($defaultRule->manager_limit)->toBe('10000000.0000')
        ->and($defaultRule->hard_cap)->toBe('50000000.0000');

    // Insert a REAL (is_sample_data = false) immutable audit log row alongside sample data
    $realLogId = app(SecurityAuditLogger::class)->logTenantEvent(
        tenantId: $tenantId,
        branchId: $branchId,
        actorId: $userId,
        eventType: 'REAL_SECURITY_EVENT',
        auditMetadata: ['must_survive_purge' => true],
        isSampleData: false,
    );

    // Execute DELETE /api/onboarding/sample-data via app_compliance_worker
    $purge = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/onboarding/sample-data');

    $purge->assertStatus(200)
        ->assertJsonPath('status', 'sample_data_purged')
        ->assertJsonPath('has_sample_data', false);
    expect($purge->json('total_deleted_rows'))->toBeGreaterThanOrEqual(8);

    // Verify ALL sample data (including immutable journal_entries, pos_orders, stock_movements, activity_logs) are GONE
    // while the real activity_logs row (is_sample_data = false) SURVIVED 100%!
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($realLogId): void {
        expect($conn->table('products')->where('is_sample_data', true)->count())->toBe(0)
            ->and($conn->table('pos_orders')->where('is_sample_data', true)->count())->toBe(0)
            ->and($conn->table('journal_entries')->where('is_sample_data', true)->count())->toBe(0)
            ->and($conn->table('stock_movements')->where('is_sample_data', true)->count())->toBe(0)
            ->and($conn->table('activity_logs')->where('is_sample_data', true)->count())->toBe(0)
            ->and($conn->table('activity_logs')->where('id', $realLogId)->exists())->toBeTrue();
    });

    // Skip Step 6 & Launch
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['skip' => true])
        ->assertStatus(200)
        ->assertJsonPath('sandbox_role_preview_enabled', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    // Non-Trial tenant MUST be rejected with 403 SAMPLE_DATA_PURGE_TRIAL_ONLY
    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $tenantId)->update(['status' => 'ACTIVE']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/onboarding/sample-data')
        ->assertStatus(403)
        ->assertJsonPath('code', 'SAMPLE_DATA_PURGE_TRIAL_ONLY');
});

