<?php

declare(strict_types=1);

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
 * Helper to bootstrap an authenticated tenant workspace with default approval rules.
 *
 * @return array{tenant_id: string, user_id: string, unit_id: string, branch_id: string}
 */
function bootstrapSprint2BTenant(
    mixed $test,
    string $email,
    string $company,
    string $tier = 'BUSINESS',
    string $entityType = 'CV',
    string $sodProfile = 'STRICT',
): array {
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin '.$company,
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => $company,
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $company).'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => $entityType,
            'sod_profile' => $sodProfile,
            'legal_name' => $company,
            'display_name' => $company,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat',
            'code' => 'HQ-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'CRM'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'ACCOUNTANT', 'WAREHOUSE_STAFF', 'SALES_STAFF'],
        ])
        ->assertStatus(200);

    if ($sodProfile === 'STRICT') {
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->putJson('https://app.japra.com/api/onboarding/step-5', [
                'preset' => 'MODERATE',
            ])
            ->assertStatus(200);
    }

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    if ($tier !== 'TRIAL') {
        DB::connection('pgsql_super_admin')->table('tenants')
            ->where('id', $tenantId)
            ->update([
                'subscription_tier' => $tier,
                'status' => 'ACTIVE',
                'updated_at' => now(),
            ]);
    }

    return [
        'tenant_id' => $tenantId,
        'user_id' => $userId,
        'unit_id' => (string) $step2->json('business_unit.id'),
        'branch_id' => (string) $step3->json('branch.id'),
    ];
}

it('enforces Controls & SoD gates: Auditor Email 72h rotation, CV downgrade, and Approval Rule loosening vs tightening auto-escalation', function (): void {
    $ctx = bootstrapSprint2BTenant($this, 'ta.controls@cvjaya.co.id', 'CV Jaya Makmur', 'BUSINESS', 'CV', 'STRICT');

    // 1. Register Auditor Email: cannot equal TA email
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'ta.controls@cvjaya.co.id',
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'AUDITOR_EMAIL_MUST_BE_INDEPENDENT');

    // Register valid Auditor Email & verify
    $reg = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'auditor@kap-independen.co.id',
        ]);
    $reg->assertStatus(200)
        ->assertJsonPath('auditor_email_status', 'PENDING_VERIFICATION');

    $devCode = (string) $reg->json('dev_verification_code');
    expect($devCode)->toMatch('/^\d{6}$/');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email/verify', [
            'code' => $devCode,
        ])
        ->assertStatus(200)
        ->assertJsonPath('auditor_email_status', 'VERIFIED');

    // 2. Rotating verified Auditor Email without 2FA is blocked with MFA_SETUP_REQUIRED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'auditor2@kap-independen.co.id',
            'online_pin' => '739154',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'MFA_SETUP_REQUIRED');

    // Enable MFA for TA directly for testing high-risk gates
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true]);

    // 3. Activate 24h PIN cooling period and confirm CV downgrade is blocked
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['pin_cooling_ends_at' => now()->addHours(12)]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/sod-profile', [
            'target_profile' => 'LIGHT',
            'online_pin' => '739154',
            'reason' => 'Tim cabang masih 3 orang sehingga membutuhkan fleksibilitas operasional sementara.',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'PIN_RESET_COOLING_PERIOD_ACTIVE');

    // Clear cooling period -> Rotation starts 72h security delay, and can be cancelled
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['pin_cooling_ends_at' => null]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'auditor-new@kap-independen.co.id',
            'online_pin' => '739154',
        ])
        ->assertStatus(200)
        ->assertJsonPath('auditor_email_status', 'ROTATION_PENDING')
        ->assertJsonPath('auditor_pending_email', 'auditor-new@kap-independen.co.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email/cancel-rotation')
        ->assertStatus(200)
        ->assertJsonPath('auditor_email_status', 'VERIFIED')
        ->assertJsonPath('auditor_email', 'auditor@kap-independen.co.id');

    // 4. Approval Rules: load overview, create an in-flight Tier 1 PO of Rp 6,000,000, tighten limit to Rp 5,000,000 -> auto-escalated!
    $overview = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/controls');
    $overview->assertStatus(200);
    $poRule = collect($overview->json('approval_rules'))->firstWhere('transaction_type', 'PURCHASE_ORDER');
    expect($poRule)->not->toBeNull();

    // Create a Branch Manager & Purchasing staff so Tier 1 routing applies
    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $bmRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'BRANCH_MANAGER')['id'];
    $purchasingRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'PURCHASING')['id'];

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'BM Pusat',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'bm.controls@cvjaya.co.id',
        'password' => 'BmPass#2026',
        'pos_pin' => '482916',
        'role_ids' => [$bmRoleId],
    ])->assertStatus(201);

    $purchasing = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Staf Purchasing',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'po.controls@cvjaya.co.id',
        'password' => 'PoPass#2026',
        'role_ids' => [$purchasingRoleId],
    ]);
    $purchasing->assertStatus(201);
    $purchasingId = (string) $purchasing->json('member.id');

    // Insert a pending Tier 1 PO worth Rp 6,000,000
    $approvalId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('approval_items')->insert([
        'id' => $approvalId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'subject_type' => 'PURCHASE_ORDER',
        'subject_id' => Uuid::v7()->toRfc4122(),
        'subject_reference' => 'PO-2026-0001',
        'subject_summary' => 'Pembelian bahan baku',
        'maker_user_id' => $purchasingId,
        'amount' => 6000000,
        'tier_level' => 1,
        'status' => 'PENDING',
        'version' => 1,
        'first_submitted_at' => now(),
        'sla_due_at' => now()->addDay(),
        'timeline' => json_encode([]),
    ]);

    // Tightening Manager Limit from 10M -> 5M requires NO PIN and auto-escalates PO-2026-0001
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/controls/approval-rules/{$poRule['id']}", [
            'manager_limit' => 5000000,
            'hard_cap' => 25000000,
        ])
        ->assertStatus(200)
        ->assertJsonPath('direction', 'TIGHTENED')
        ->assertJsonPath('in_flight_escalated_count', 1);

    $escalatedRow = DB::connection('pgsql_super_admin')->table('approval_items')->where('id', $approvalId)->first();
    expect($escalatedRow->status)->toBe('ESCALATED')
        ->and((int) $escalatedRow->tier_level)->toBe(2)
        ->and($escalatedRow->rule_code)->toBe('MANAGER_LIMIT_EXCEEDED');

    // Loosening requires Online PIN
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/controls/approval-rules/{$poRule['id']}", [
            'manager_limit' => 15000000,
            'hard_cap' => 75000000,
            'online_pin' => '739154',
        ])
        ->assertStatus(200)
        ->assertJsonPath('direction', 'LOOSENED');

    // 5. CV Downgrade STRICT -> LIGHT succeeds with MFA + Auditor Email + Online PIN + reason >= 15 chars
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/sod-profile', [
            'target_profile' => 'LIGHT',
            'online_pin' => '739154',
            'reason' => 'Transisi struktur operasional CV dengan pengawasan penuh oleh KAP eksternal.',
        ])
        ->assertStatus(200)
        ->assertJsonPath('sod_profile', 'LIGHT');
});

it('enforces Approval Inbox Primary Read, Tier 1/2 routing, optimistic lock 409, Deputy COI, 2nd resubmit auto-escalation, Bulk Approve 5 criteria, and Read-Only cleanup', function (): void {
    $ctx = bootstrapSprint2BTenant($this, 'ta.approvals@ptalpha.co.id', 'PT Alpha Niaga', 'BUSINESS', 'PT', 'STRICT');

    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $bmRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'BRANCH_MANAGER')['id'];
    $purchasingRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'PURCHASING')['id'];

    // Create Branch Manager & Purchasing Staff at Cabang Pusat
    $bmCreate = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Manajer Pusat',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'bm.alpha@ptalpha.co.id',
        'password' => 'BmAlpha#2026',
        'pos_pin' => '482916',
        'role_ids' => [$bmRoleId],
    ]);
    $bmCreate->assertStatus(201);
    $bmId = (string) $bmCreate->json('member.id');
    $bmTempPass = 'BmAlpha#2026';

    $poCreate = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Purchasing Pusat',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => 'PoAlpha#2026',
        'role_ids' => [$purchasingRoleId],
    ]);
    $poCreate->assertStatus(201);
    $poTempPass = 'PoAlpha#2026';

    // Appoint BM as active Deputy Approver to verify Manager Limit Bypass Guard on own branch!
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/deputies', [
        'deputy_user_id' => $bmId,
        'starts_at' => now()->subHour()->toIso8601String(),
        'ends_at' => now()->addDays(5)->toIso8601String(),
        'grant_payroll_final' => false,
        'grant_bank_settlement' => false,
        'online_pin' => '739154',
    ])->assertStatus(201);

    // TA in STRICT mode cannot submit branch transactions (STRICT_TA_CREATE_BLOCKED)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/submit', [
            'branch_id' => $ctx['branch_id'],
            'subject_type' => 'PURCHASE_ORDER',
            'subject_reference' => 'PO-TA-BLOCKED',
            'subject_summary' => 'Blocked TA draft',
            'amount' => 1000000,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'STRICT_TA_CREATE_BLOCKED');

    // Log out TA, log in as Purchasing Staff
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => $poTempPass,
    ])->assertStatus(200);

    // 1. Submit PO <= Manager Limit (Rp 500,000 -> bulk eligible) & PO > 10% limit (Rp 2,000,000 -> not bulk eligible) & PO > Manager Limit (Rp 15,000,000 -> Escalated to TA)
    $smallPo = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-SMALL-01',
        'subject_summary' => 'ATK Kantor',
        'amount' => 500000,
    ]);
    $smallPo->assertStatus(201)
        ->assertJsonPath('item.tier_level', 1)
        ->assertJsonPath('item.status', 'PENDING');

    $mediumPo = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-MED-02',
        'subject_summary' => 'Restok barang reguler',
        'amount' => 2500000,
    ]);
    $mediumPo->assertStatus(201)->assertJsonPath('item.tier_level', 1);

    $largePo = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-LARGE-03',
        'subject_summary' => 'Pembelian mesin display',
        'amount' => 15000000,
    ]);
    $largePo->assertStatus(201)
        ->assertJsonPath('item.tier_level', 2)
        ->assertJsonPath('item.status', 'ESCALATED')
        ->assertJsonPath('item.rule_code', 'MANAGER_LIMIT_EXCEEDED');

    // Switch to Branch Manager (who is also Deputy)
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'bm.alpha@ptalpha.co.id',
        'password' => $bmTempPass,
    ])->assertStatus(200);

    // GET /api/approvals MUST route to Primary DB (pgsql_write) via #[RequiresPrimaryRead]
    $inbox = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/approvals?tab=pending');
    $inbox->assertStatus(200)
        ->assertHeader('X-Japra-Connection', 'pgsql_write');

    // 2. Bulk Approve: smallPo (500k <= 10% of 10M) approved, mediumPo (2.5M > 10%) skipped!
    $bulk = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/bulk-approve', [
        'items' => [
            ['id' => $smallPo->json('item.id'), 'version' => 1],
            ['id' => $mediumPo->json('item.id'), 'version' => 1],
        ],
    ]);
    $bulk->assertStatus(200)
        ->assertJsonPath('approved_count', 1)
        ->assertJsonPath('skipped_count', 1)
        ->assertJsonPath('summary', '1 approved, 1 skipped');

    // 3. Optimistic Lock 409 on stale version of already-approved smallPo
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$smallPo->json('item.id')}/approve", [
            'version' => 1,
        ])
        ->assertStatus(409)
        ->assertJsonPath('rule_code', 'APPROVAL_STATE_CONFLICT');

    // 4. Manager Limit Bypass Guard: BM acting as Deputy CANNOT approve largePo from own home branch!
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$largePo->json('item.id')}/approve", [
            'version' => 1,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'DEPUTY_CONFLICT_OF_INTEREST');

    // 5. Request Changes x 2 -> 2nd resubmit auto-escalates with APPROVAL_RESUBMIT_LIMIT_ESCALATED
    $mediumId = (string) $mediumPo->json('item.id');
    $reqChanges1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/request-changes", [
            'version' => 1,
            'decision_notes' => 'Lampirkan penawaran vendor pembanding.',
        ]);
    $reqChanges1->assertStatus(200)
        ->assertJsonPath('item.status', 'REQUEST_CHANGES');

    // Purchasing resubmits #1 -> stale version is rejected (409 APPROVAL_STATE_CONFLICT), current version succeeds
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => $poTempPass,
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/resubmit", [
            'version' => 1,
            'resubmit_notes' => 'Stale version attempt.',
        ])
        ->assertStatus(409)
        ->assertJsonPath('error', 'APPROVAL_STATE_CONFLICT');

    $resub1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/resubmit", [
            'version' => (int) $reqChanges1->json('item.version'),
            'resubmit_notes' => 'Sudah melampirkan 2 penawaran.',
        ]);
    $resub1->assertStatus(200)
        ->assertJsonPath('item.tier_level', 1)
        ->assertJsonPath('item.resubmit_count', 1);

    // BM requests changes a 2nd time
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'bm.alpha@ptalpha.co.id',
        'password' => $bmTempPass,
    ])->assertStatus(200);

    $reqChanges2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/request-changes", [
            'version' => (int) $resub1->json('item.version'),
            'decision_notes' => 'Masih perlu revisi termin pembayaran.',
        ]);
    $reqChanges2->assertStatus(200);

    // Purchasing resubmits #2 -> auto-escalated to Tier 2 TA with APPROVAL_RESUBMIT_LIMIT_ESCALATED!
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => $poTempPass,
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/resubmit", [
            'version' => (int) $reqChanges2->json('item.version'),
            'resubmit_notes' => 'Termin sudah diubah menjadi NET 30.',
        ])
        ->assertStatus(200)
        ->assertJsonPath('item.tier_level', 2)
        ->assertJsonPath('item.status', 'ESCALATED')
        ->assertJsonPath('item.rule_code', 'APPROVAL_RESUBMIT_LIMIT_ESCALATED');

    // 6. SUSPENDED_READ_ONLY: Approve is blocked, Reject remains allowed for queue cleanup!
    $totp = app(\App\Services\Auth\TotpService::class);
    $secret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $secret]);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $taLogin = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'ta.approvals@ptalpha.co.id',
        'password' => 'StrongPass#2026',
    ]);
    $taLogin->assertStatus(200);
    if ($taLogin->json('status') === 'mfa_required') {
        $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/mfa/verify', [
            'code' => $totp->generateCode($secret),
        ])->assertStatus(200);
    }

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['status' => 'SUSPENDED_READ_ONLY']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$largePo->json('item.id')}/approve", [
            'version' => 1,
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUBSCRIPTION_READ_ONLY_TA');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$largePo->json('item.id')}/reject", [
            'version' => 1,
            'decision_notes' => 'Pembersihan antrean saat langganan ditangguhkan.',
        ])
        ->assertStatus(200)
        ->assertJsonPath('item.status', 'REJECTED');
});

it('serves Activity Log keyset pagination, #[StreamedRoute] CSV export with Basic plan gate, and role-aware Dashboard KPIs with zero payroll leakage', function (): void {
    $ctx = bootstrapSprint2BTenant($this, 'ta.dash@umkmsejahtera.co.id', 'UMKM Sejahtera', 'BUSINESS', 'UMKM', 'LIGHT');

    // 1. Light profile Single-Owner Override: blocked without verified Auditor Email, succeeds once verified + MFA + Online PIN
    $selfItem = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'branch_id' => $ctx['branch_id'],
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-UMKM-01',
        'subject_summary' => 'Pembelian stok harian pemilik',
        'amount' => 12000000,
    ]);
    $selfItem->assertStatus(201)->assertJsonPath('item.requires_single_owner_override', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$selfItem->json('item.id')}/approve", [
            'version' => 1,
            'online_pin' => '739154',
            'override_reason' => 'Pengadaan darurat akhir pekan untuk cabang utama.',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING');

    // Verify Auditor Email + enable MFA -> Single-Owner Override succeeds!
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update([
            'auditor_email' => 'pengawas@umkmsejahtera.co.id',
            'auditor_email_status' => 'VERIFIED',
            'auditor_email_verified_at' => now(),
            'single_owner_override_enabled' => true,
        ]);
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$selfItem->json('item.id')}/approve", [
            'version' => 1,
            'online_pin' => '739154',
            'override_reason' => 'Pengadaan darurat akhir pekan untuk cabang utama.',
        ])
        ->assertStatus(200)
        ->assertJsonPath('item.status', 'APPROVED')
        ->assertJsonPath('item.rule_code', 'SINGLE_OWNER_OVERRIDE');

    // 2. Activity Log keyset pagination & #[StreamedRoute] CSV export
    $logPage = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/activity-logs?limit=10');
    $logPage->assertStatus(200)
        ->assertJsonPath('can_export_audit', true);
    expect(count($logPage->json('items')))->toBeGreaterThan(0);

    $csvResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/api/workspace/activity-logs/export');
    $csvResp->assertStatus(200)
        ->assertHeader('X-Japra-Streamed', 'true');
    $csvBody = $csvResp->streamedContent();
    expect($csvBody)->toContain('event_type')
        ->and($csvBody)->toContain('SINGLE_OWNER_OVERRIDE');

    // Downgrade tier to BASIC -> CSV export blocked with 403 MODULE_NOT_IN_PLAN
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['subscription_tier' => 'BASIC']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/activity-logs/export')
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'MODULE_NOT_IN_PLAN');

    // Restore BUSINESS & check Executive TA Dashboard Summary + 14-day sales trend
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['subscription_tier' => 'BUSINESS']);

    // Add a second active branch plus posted B2B & POS sales to verify 14-day trend and branch isolation
    $otherBranchId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $otherBranchId,
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['unit_id'],
        'code' => 'SUB-02',
        'name' => 'Cabang Kedua',
        'timezone' => 'Asia/Jakarta',
        'status' => 'ACTIVE',
    ]);

    $customerId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-QA-01',
        'name' => 'Pelanggan Trend',
    ]);

    $todayInTz = now()->setTimezone('Asia/Jakarta')->startOfDay();
    $yesterdayUtc = $todayInTz->copy()->subDay()->addHours(10)->utc();
    $todayUtc = $todayInTz->copy()->addHours(9)->utc();

    DB::connection('pgsql_super_admin')->table('sales_invoices')->insert([
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $customerId,
            'invoice_number' => 'INV-TREND-01',
            'status' => 'ISSUED',
            'total_amount' => 1250000,
            'due_date' => now()->addDays(7)->toDateString(),
            'created_by' => $ctx['user_id'],
            'created_at' => $todayUtc,
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $otherBranchId,
            'customer_id' => $customerId,
            'invoice_number' => 'INV-TREND-02',
            'status' => 'PAID',
            'total_amount' => 750000,
            'due_date' => now()->addDays(7)->toDateString(),
            'created_by' => $ctx['user_id'],
            'created_at' => $todayUtc,
        ],
        [
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'customer_id' => $customerId,
            'invoice_number' => 'INV-TREND-DRAFT',
            'status' => 'DRAFT',
            'total_amount' => 999999,
            'due_date' => now()->addDays(7)->toDateString(),
            'created_by' => $ctx['user_id'],
            'created_at' => $todayUtc,
        ],
    ]);

    $deviceId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('pos_devices')->insert([
        'id' => $deviceId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'device_name' => 'POS Trend 01',
        'device_fingerprint' => 'fp-trend-01',
        'device_public_key' => 'pub-trend-01',
        'public_key_thumbprint' => 'thumb-trend-01',
        'token_expires_at' => now()->addDays(30),
        'eoek_hash' => 'hash-trend-01',
    ]);

    $shiftId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('pos_shifts')->insert([
        'id' => $shiftId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'device_id' => $deviceId,
        'cashier_user_id' => $ctx['user_id'],
        'client_generated_uuid' => Uuid::v7()->toRfc4122(),
        'opened_at' => $yesterdayUtc,
    ]);

    DB::connection('pgsql_super_admin')->table('pos_orders')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'pos_shift_id' => $shiftId,
        'device_id' => $deviceId,
        'client_generated_uuid' => Uuid::v7()->toRfc4122(),
        'receipt_number' => 'RCP-TREND-01',
        'payment_method' => 'CASH',
        'subtotal_amount' => 450000,
        'total_amount' => 450000,
        'status' => 'COMMITTED',
        'transaction_timestamp' => $yesterdayUtc,
        'posting_date' => $todayInTz->copy()->subDay()->toDateString(),
    ]);

    $taDash = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/summary');
    $taDash->assertStatus(200)
        ->assertJsonPath('view_mode', 'EXECUTIVE_TA')
        ->assertJsonPath('kpis.single_owner_overrides_7d', 1);

    $taTrend = $taDash->json('sales_trend_14d');
    expect($taTrend)->toBeArray()->toHaveCount(14)
        ->and($taTrend[12]['date'])->toBe($todayInTz->copy()->subDay()->toDateString())
        ->and((float) $taTrend[12]['pos_sales'])->toBe(450000.0)
        ->and($taTrend[13]['date'])->toBe($todayInTz->toDateString())
        ->and((float) $taTrend[13]['b2b_sales'])->toBe(2000000.0)
        ->and((float) $taTrend[13]['total_sales'])->toBe(2000000.0);

    // 3. Create Branch Manager -> check BM Dashboard zero payroll leakage, branch-scoped trend & BRANCH_CONTEXT_MISMATCH guard
    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $bmRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'BRANCH_MANAGER')['id'];

    $bmCreate = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'BM UMKM',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'bm@umkmsejahtera.co.id',
        'password' => 'BmUmkm#2026',
        'pos_pin' => '482916',
        'role_ids' => [$bmRoleId],
    ]);
    $bmCreate->assertStatus(201);
    $bmPass = 'BmUmkm#2026';

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'bm@umkmsejahtera.co.id',
        'password' => $bmPass,
    ])->assertStatus(200);

    $bmDash = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/dashboard/summary');
    $bmDash->assertStatus(200)
        ->assertJsonPath('view_mode', 'BRANCH_MANAGER')
        ->assertJsonPath('payroll_data_excluded', true);

    $bmTrend = $bmDash->json('sales_trend_14d');
    expect($bmTrend)->toBeArray()->toHaveCount(14)
        ->and((float) $bmTrend[12]['pos_sales'])->toBe(450000.0)
        ->and((float) $bmTrend[13]['b2b_sales'])->toBe(1250000.0)
        ->and((float) $bmTrend[13]['total_sales'])->toBe(1250000.0);

    // Attempting to query another branch ID triggers 403 BRANCH_CONTEXT_MISMATCH
    $unassignedBranchId = Uuid::v7()->toRfc4122();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/dashboard/summary?branch_id={$unassignedBranchId}")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');
});

it('blocks branchless non-TA members from submitting approvals for arbitrary branches and requires a branch when assigning branch roles to a branchless member', function (): void {
    $ctx = bootstrapSprint2BTenant($this, 'ta.branchless@ptgamma.co.id', 'PT Gamma Niaga', 'BUSINESS', 'PT', 'STRICT');

    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $purchasingRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'PURCHASING')['id'];

    $poCreate = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Purchasing Gamma',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'po.gamma@ptgamma.co.id',
        'password' => 'PoGamma#2026',
        'role_ids' => [$purchasingRoleId],
    ]);
    $poCreate->assertStatus(201);
    $poId = (string) $poCreate->json('member.id');

    // Simulate a non-TA account that lost its branch assignment (e.g. legacy data / demoted Co-Admin).
    DB::connection('pgsql_super_admin')->table('users')->where('id', $poId)->update(['branch_id' => null]);

    // 1 Account = 1 Branch: assigning branch roles to a branchless member requires a branch.
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/members/{$poId}", [
            'role_ids' => [$purchasingRoleId],
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'BRANCH_ASSIGNMENT_REQUIRED');

    expect(DB::connection('pgsql_super_admin')->table('users')->where('id', $poId)->value('branch_id'))->toBeNull();

    // Assigning the branch together with the roles restores a branchless member's scope.
    $po2Create = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Purchasing Gamma Dua',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'po2.gamma@ptgamma.co.id',
        'password' => 'PoGamma#2026',
        'role_ids' => [$purchasingRoleId],
    ]);
    $po2Create->assertStatus(201);
    $po2Id = (string) $po2Create->json('member.id');
    DB::connection('pgsql_super_admin')->table('users')->where('id', $po2Id)->update(['branch_id' => null]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/members/{$po2Id}", [
            'role_ids' => [$purchasingRoleId],
            'branch_id' => $ctx['branch_id'],
        ])
        ->assertStatus(200);

    expect(DB::connection('pgsql_super_admin')->table('users')->where('id', $po2Id)->value('branch_id'))->toBe($ctx['branch_id']);

    // Log in as the branchless Purchasing user: submitting for any branch must be blocked.
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.gamma@ptgamma.co.id',
        'password' => 'PoGamma#2026',
    ])->assertStatus(200);

    foreach ([['branch_id' => $ctx['branch_id']], []] as $branchInput) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/approvals/submit', [
                ...$branchInput,
                'subject_type' => 'PURCHASE_ORDER',
                'subject_reference' => 'PO-BRANCHLESS-'.count($branchInput),
                'subject_summary' => 'Branchless maker draft',
                'amount' => 500000,
            ])
            ->assertStatus(403)
            ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');
    }

    expect(DB::connection('pgsql_super_admin')->table('approval_items')->where('tenant_id', $ctx['tenant_id'])->count())->toBe(0);
});

it('scopes TA inbox tab counts by branch_id, keeps My Submissions active-only, and blocks duplicate AP_SETTLEMENT requests', function (): void {
    $ctx = bootstrapSprint2BTenant($this, 'ta.scope@ptdelta.co.id', 'PT Delta Scope', 'BUSINESS', 'PT', 'STRICT');

    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $purchasingRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'PURCHASING')['id'];
    $bmRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'BRANCH_MANAGER')['id'];
    $accountantRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'ACCOUNTANT')['id'];

    $otherBranchId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $otherBranchId,
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['unit_id'],
        'code' => 'SUB-02',
        'name' => 'Cabang Kedua',
        'timezone' => 'Asia/Jakarta',
        'status' => 'ACTIVE',
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Purchasing Delta',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'po.delta@ptdelta.co.id',
        'password' => 'PoDelta#2026',
        'role_ids' => [$purchasingRoleId],
    ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'BM Delta',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'bm.delta@ptdelta.co.id',
        'password' => 'BmDelta#2026',
        'role_ids' => [$bmRoleId],
    ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Accountant Delta',
        'branch_id' => $ctx['branch_id'],
        'credential_method' => 'EMAIL',
        'email' => 'acc.delta@ptdelta.co.id',
        'password' => 'AccDelta#2026',
        'role_ids' => [$accountantRoleId],
    ])->assertStatus(201);

    // Purchasing submits 2 Tier-1 items and 1 Tier-2 item in HQ-01
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.delta@ptdelta.co.id',
        'password' => 'PoDelta#2026',
    ])->assertStatus(200);

    $approveMe = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-DELTA-DONE',
        'subject_summary' => 'Completed PO',
        'amount' => 300000,
    ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-DELTA-OPEN',
        'subject_summary' => 'Open Tier 1 PO',
        'amount' => 450000,
    ])->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-DELTA-ESC',
        'subject_summary' => 'Escalated Tier 2 PO',
        'amount' => 15000000,
    ])->assertStatus(201);

    // BM approves PO-DELTA-DONE so PUR now has 1 finalized + 2 active submissions
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'bm.delta@ptdelta.co.id',
        'password' => 'BmDelta#2026',
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.$approveMe->json('item.id').'/approve', ['version' => 1])
        ->assertStatus(200);

    // O-06 BE: Purchasing My Submissions list must match active badge count (2), leaving approved item in History
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.delta@ptdelta.co.id',
        'password' => 'PoDelta#2026',
    ])->assertStatus(200);

    $mySubs = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=my_submissions')
        ->assertStatus(200);
    expect($mySubs->json('counts.my_submissions'))->toBe(2);
    expect($mySubs->json('items'))->toHaveCount(2);
    expect(collect($mySubs->json('items'))->pluck('subject_reference')->all())
        ->not->toContain('PO-DELTA-DONE');

    // O-07: TA switching branch_id to SUB-02 must zero out branch-scoped badges while keeping needs_my_decision tenant-wide
    $totp = app(\App\Services\Auth\TotpService::class);
    $taSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taSecret]);

    $loginTa = function () use ($totp, $taSecret): void {
        $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
        $res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'ta.scope@ptdelta.co.id',
            'password' => 'StrongPass#2026',
        ]);
        $res->assertStatus(200);
        if ($res->json('status') === 'mfa_required') {
            $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($taSecret),
            ])->assertStatus(200);
        }
    };

    $loginTa();

    $taHq = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals?tab=pending&branch_id={$ctx['branch_id']}")
        ->assertStatus(200);
    expect($taHq->json('counts.pending'))->toBe(1);
    expect($taHq->json('counts.escalated'))->toBe(1);
    expect($taHq->json('counts.needs_my_decision'))->toBe(1);

    $taSub = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/approvals?tab=pending&branch_id={$otherBranchId}")
        ->assertStatus(200);
    expect($taSub->json('counts.pending'))->toBe(0);
    expect($taSub->json('counts.escalated'))->toBe(0);
    expect($taSub->json('counts.needs_my_decision'))->toBe(1);
    expect($taSub->json('items'))->toHaveCount(0);

    // O-09: Guard PayApAction::requestSettlement() against duplicate active/open AP_SETTLEMENT requests
    $supplierId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('suppliers')->insert([
        'id' => $supplierId,
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'SUP-DELTA-01',
        'name' => 'PT Pemasok Delta',
        'payment_terms_days' => 30,
        'is_sample_data' => false,
    ]);

    $billId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('supplier_bills')->insert([
        'id' => $billId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'supplier_id' => $supplierId,
        'bill_number' => 'BILL-DELTA-01',
        'vendor_invoice_no' => 'V-DELTA-01',
        'status' => 'APPROVED',
        'total_amount' => 1655000,
        'paid_amount' => 0,
        'due_date' => now()->addDays(7)->toDateString(),
        'created_by' => $ctx['user_id'],
        'is_sample_data' => false,
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'acc.delta@ptdelta.co.id',
        'password' => 'AccDelta#2026',
    ])->assertStatus(200);

    $firstSettle = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billId}/request-settlement", ['amount' => 1655000])
        ->assertStatus(200)
        ->assertJsonPath('status', 'ESCALATED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billId}/request-settlement", ['amount' => 1655000])
        ->assertStatus(409)
        ->assertJsonPath('error', 'SETTLEMENT_ALREADY_PENDING');

    expect(
        DB::connection('pgsql_super_admin')->table('approval_items')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('subject_type', 'AP_SETTLEMENT')
            ->where('subject_id', $billId)
            ->count()
    )->toBe(1);

    // After TA rejects the open settlement item, a fresh settlement request is allowed again
    $loginTa();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.$firstSettle->json('approval_item_id').'/reject', [
            'version' => 1,
            'decision_notes' => 'Perlu verifikasi ulang nominal.',
        ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'acc.delta@ptdelta.co.id',
        'password' => 'AccDelta#2026',
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/ap/{$billId}/request-settlement", ['amount' => 1655000])
        ->assertStatus(200);
});

it('requires version optimistic lock on resubmit and restricts bulk_eligible by status, tier authority, and SoD', function (): void {
    $taEmail = 'ta.epsilon@ptepsilon.co.id';
    $ctx = bootstrapSprint2BTenant($this, $taEmail, 'PT Epsilon Niaga', 'BUSINESS', 'PT', 'STRICT');
    $branchId = $ctx['branch_id'];
    $totp = app(\App\Services\Auth\TotpService::class);
    $secret = $totp->generateSecret();

    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $secret]);

    $rolesResp = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $bmRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'BRANCH_MANAGER')['id'];
    $staffRoleId = collect($rolesResp->json('roles'))->firstWhere('code', 'PURCHASING')['id'];

    $bmEmail = 'bm.epsilon@ptepsilon.co.id';
    $bmTempPass = 'BmEps#2026';
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'BM Epsilon',
        'branch_id' => $branchId,
        'credential_method' => 'EMAIL',
        'email' => $bmEmail,
        'password' => $bmTempPass,
        'role_ids' => [$bmRoleId],
    ])->assertStatus(201);

    $staffEmail = 'po.epsilon@ptepsilon.co.id';
    $staffTempPass = 'PoEps#2026';
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', [
        'full_name' => 'Purchasing Epsilon',
        'branch_id' => $branchId,
        'credential_method' => 'EMAIL',
        'email' => $staffEmail,
        'password' => $staffTempPass,
        'role_ids' => [$staffRoleId],
    ])->assertStatus(201);

    $loginTa = function () use ($taEmail, $totp, $secret): void {
        $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
        $res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);
        if ($res->json('status') === 'mfa_required') {
            $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($secret),
            ])->assertStatus(200);
        }
    };

    $loginUser = function (string $email, string $password): void {
        $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
        $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => $password,
        ])->assertStatus(200);
    };

    // Staff creates 2 small POs (<= 10% of 10M): one to approve, one to escalate via 2x resubmit
    $loginUser($staffEmail, $staffTempPass);
    $smallApprovedRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'branch_id' => $branchId,
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-EPS-001',
        'subject_summary' => 'ATK Bulanan',
        'amount' => 450000,
    ])->assertStatus(201);
    $smallApprovedId = (string) $smallApprovedRes->json('item.id');

    $smallEscalatedRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'branch_id' => $branchId,
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-EPS-002',
        'subject_summary' => 'Toner Printer',
        'amount' => 600000,
    ])->assertStatus(201);
    $smallEscalatedId = (string) $smallEscalatedRes->json('item.id');

    // Non-approver maker viewing own PENDING item cannot bulk approve (authority guard)
    $staffSubmissions = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=my_submissions')
        ->assertStatus(200);
    $staffRow = collect($staffSubmissions->json('items'))->firstWhere('id', $smallApprovedId);
    expect($staffRow['bulk_eligible'])->toBeFalse();
    expect($staffRow['bulk_ineligible_reason'])->toBe('Your role does not have approval authority.');

    // Resubmit missing version fails 422, then escalate PO-EPS-002 via 2 cycles of request-changes + resubmit
    $loginUser($bmEmail, $bmTempPass);
    $rc1 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallEscalatedId}/request-changes", [
        'version' => 1,
        'decision_notes' => 'Revise quantity.',
    ])->assertStatus(200);

    $loginUser($staffEmail, $staffTempPass);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallEscalatedId}/resubmit", [
        'resubmit_notes' => 'Missing version should fail validation.',
    ])->assertStatus(422);

    $resub1 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallEscalatedId}/resubmit", [
        'version' => (int) $rc1->json('item.version'),
        'resubmit_notes' => 'Revised #1.',
    ])->assertStatus(200);

    $loginUser($bmEmail, $bmTempPass);
    $rc2 = $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallEscalatedId}/request-changes", [
        'version' => (int) $resub1->json('item.version'),
        'decision_notes' => 'Confirm unit price.',
    ])->assertStatus(200);

    $loginUser($staffEmail, $staffTempPass);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallEscalatedId}/resubmit", [
        'version' => (int) $rc2->json('item.version'),
        'resubmit_notes' => 'Revised #2 -> auto escalates.',
    ])->assertStatus(200)
        ->assertJsonPath('item.tier_level', 2)
        ->assertJsonPath('item.status', 'ESCALATED');

    // BM approves PO-EPS-001 (so it becomes APPROVED in History), while PO-EPS-002 is ESCALATED Tier 2
    $loginUser($bmEmail, $bmTempPass);
    $bmPending = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending')
        ->assertStatus(200);
    $bmPendingRow = collect($bmPending->json('items'))->firstWhere('id', $smallApprovedId);
    expect($bmPendingRow['bulk_eligible'])->toBeTrue();
    expect($bmPendingRow['bulk_ineligible_reason'])->toBeNull();

    // BM cannot bulk approve Tier 2 ESCALATED item even when amount <= 10% limit
    $bmEscalated = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=escalated')
        ->assertStatus(200);
    $bmEscalatedRow = collect($bmEscalated->json('items'))->firstWhere('id', $smallEscalatedId);
    expect($bmEscalatedRow)->not->toBeNull();
    expect($bmEscalatedRow['bulk_eligible'])->toBeFalse();
    expect($bmEscalatedRow['bulk_ineligible_reason'])->toBe('Escalated Tier 2 items require Tenant Admin or Deputy authority.');

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/approvals/{$smallApprovedId}/approve", [
        'version' => 1,
        'decision_notes' => 'Approved within limit.',
    ])->assertStatus(200);

    $loginTa();

    $taHistory = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history')
        ->assertStatus(200);
    $approvedItem = collect($taHistory->json('items'))->firstWhere('id', $smallApprovedId);
    expect($approvedItem)->not->toBeNull();
    expect($approvedItem['bulk_eligible'])->toBeFalse();
    expect($approvedItem['bulk_ineligible_reason'])->toContain('APPROVED');

    $taEscalated = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=escalated')
        ->assertStatus(200);
    $escalatedForTa = collect($taEscalated->json('items'))->firstWhere('id', $smallEscalatedId);
    expect($escalatedForTa)->not->toBeNull();
    expect($escalatedForTa['bulk_eligible'])->toBeTrue();
    expect($escalatedForTa['bulk_ineligible_reason'])->toBeNull();

    // Switch tenant to LIGHT so TA can submit PO-EPS-003 and only SoD self-maker blocks bulk eligibility
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['sod_profile' => 'LIGHT', 'single_owner_override_enabled' => false]);

    $taSelfRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/approvals/submit', [
        'branch_id' => $branchId,
        'subject_type' => 'PURCHASE_ORDER',
        'subject_reference' => 'PO-EPS-003',
        'subject_summary' => 'TA Self PO',
        'amount' => 300000,
    ])->assertStatus(201);
    $taSelfId = (string) $taSelfRes->json('item.id');

    $taMySubs = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=my_submissions')
        ->assertStatus(200);
    $selfForTa = collect($taMySubs->json('items'))->firstWhere('id', $taSelfId);
    expect($selfForTa)->not->toBeNull();
    expect($selfForTa['bulk_eligible'])->toBeFalse();
    expect($selfForTa['bulk_ineligible_reason'])->toBe('Maker cannot bulk-approve own transaction.');
});

it('resolves subject_details for AP_SETTLEMENT, SALES_ORDER, MANUAL_JOURNAL, ad-hoc submissions, and legacy SUPPLIER_BANK_CHANGE fallback', function (): void {
    $taEmail = 'ta.zeta@ptzeta.co.id';
    $ctx = bootstrapSprint2BTenant($this, $taEmail, 'PT Zeta Mandiri', 'BUSINESS', 'PT', 'LIGHT');
    $branchId = $ctx['branch_id'];
    $tenantId = $ctx['tenant_id'];
    $userId = $ctx['user_id'];

    $supplierId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('suppliers')->insert([
        'id' => $supplierId,
        'tenant_id' => $tenantId,
        'code' => 'SUP-ZETA-01',
        'name' => 'PT Pemasok Zeta',
        'payment_terms_days' => 30,
        'bank_code' => 'MANDIRI',
        'bank_account_number' => '8880077777',
        'bank_account_holder' => 'PT Pemasok Zeta',
        'bank_change_status' => 'NONE',
        'is_sample_data' => false,
    ]);

    $billId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('supplier_bills')->insert([
        'id' => $billId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'supplier_id' => $supplierId,
        'bill_number' => 'BILL-ZETA-01',
        'vendor_invoice_no' => 'V-ZETA-01',
        'status' => 'APPROVED',
        'total_amount' => 1500000,
        'paid_amount' => 250000,
        'due_date' => '2026-12-31',
        'created_by' => $userId,
        'is_sample_data' => false,
    ]);

    $customerId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $tenantId,
        'code' => 'CUST-ZETA-01',
        'name' => 'PT Pelanggan Zeta',
        'payment_terms_days' => 14,
        'credit_limit' => 50000000,
        'is_sample_data' => false,
    ]);

    $soId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('sales_orders')->insert([
        'id' => $soId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'customer_id' => $customerId,
        'so_number' => 'SO-ZETA-01',
        'status' => 'PENDING_APPROVAL',
        'payment_terms_type' => 'CREDIT',
        'discount_amount' => 50000,
        'has_special_discount' => true,
        'total_amount' => 945000,
        'notes' => 'Prioritize delivery',
        'created_by' => $userId,
        'is_sample_data' => false,
    ]);

    $coaId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('chart_of_accounts')->insert([
        'id' => $coaId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'code' => '6100-ZETA',
        'name' => 'Beban Operasional Zeta',
        'account_type' => 'EXPENSE',
        'is_interbranch_clearing' => false,
        'is_system_account' => false,
    ]);

    $settleItemId = Uuid::v7()->toRfc4122();
    $soItemId = Uuid::v7()->toRfc4122();
    $mjItemId = Uuid::v7()->toRfc4122();
    $adhocItemId = Uuid::v7()->toRfc4122();
    $legacyBankItemId = Uuid::v7()->toRfc4122();

    $insertItem = static function (string $id, string $type, string $subjectId, string $ref, string $summary, float $amount, string $status, ?array $payload) use ($tenantId, $branchId, $userId): void {
        DB::connection('pgsql_super_admin')->table('approval_items')->insert([
            'id' => $id,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'subject_type' => $type,
            'subject_id' => $subjectId,
            'subject_reference' => $ref,
            'subject_summary' => $summary,
            'maker_user_id' => $userId,
            'amount' => $amount,
            'tier_level' => 1,
            'status' => $status,
            'rule_code' => 'STANDARD',
            'resubmit_count' => 0,
            'version' => 1,
            'sla_due_at' => now()->addDay(),
            'action_payload' => $payload !== null ? json_encode($payload) : null,
            'timeline' => json_encode([]),
            'is_sample_data' => false,
        ]);
    };

    $insertItem($settleItemId, 'AP_SETTLEMENT', $billId, 'BILL-ZETA-01', 'Settle BILL-ZETA-01', 1250000, 'PENDING', ['amount' => 1250000]);
    $insertItem($soItemId, 'SO', $soId, 'SO-ZETA-01', 'Sales Order SO-ZETA-01', 945000, 'PENDING', null);
    $insertItem($mjItemId, 'MANUAL_JOURNAL', Uuid::v7()->toRfc4122(), 'MJ-20261130', 'Accrual adjustment', 500000, 'PENDING', [
        'posting_date' => '2026-11-30',
        'description' => 'Monthly accrual adjustment',
        'lines' => [
            ['coa_id' => $coaId, 'coa_code' => '6100-ZETA', 'debit' => 500000, 'credit' => 0, 'memo' => 'Ops cost'],
            ['coa_id' => null, 'coa_code' => '2100', 'debit' => 0, 'credit' => 500000, 'memo' => 'Accrued payable'],
        ],
    ]);
    $insertItem($adhocItemId, 'PURCHASE_ORDER', Uuid::v7()->toRfc4122(), 'PO-ADHOC-01', 'Ad-hoc purchase approval', 350000, 'PENDING', null);
    $insertItem($legacyBankItemId, 'SUPPLIER_BANK_CHANGE', $supplierId, 'SUP-ZETA-01', 'Legacy bank switch to BCA', 0, 'APPROVED', null);

    $pendingRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=pending')
        ->assertStatus(200);

    $pendingById = collect($pendingRes->json('items'))->keyBy('id');
    expect($pendingById[$settleItemId]['subject_details']['kind'])->toBe('AP_SETTLEMENT');
    expect((float) $pendingById[$settleItemId]['subject_details']['bill_total_amount'])->toBe(1500000.0);
    expect((float) $pendingById[$settleItemId]['subject_details']['requested_settlement_amount'])->toBe(1250000.0);
    expect((float) $pendingById[$settleItemId]['subject_details']['remaining_after_settlement'])->toBe(0.0);

    expect($pendingById[$soItemId]['subject_details']['kind'])->toBe('SALES_ORDER');
    expect($pendingById[$soItemId]['subject_details']['so_number'])->toBe('SO-ZETA-01');
    expect($pendingById[$soItemId]['subject_details']['customer_name'])->toBe('PT Pelanggan Zeta');
    expect($pendingById[$soItemId]['subject_details']['payment_terms_type'])->toBe('CREDIT');

    expect($pendingById[$mjItemId]['subject_details']['kind'])->toBe('MANUAL_JOURNAL');
    expect($pendingById[$mjItemId]['subject_details']['posting_date'])->toBe('2026-11-30');
    expect((float) $pendingById[$mjItemId]['subject_details']['total_debit'])->toBe(500000.0);
    expect($pendingById[$mjItemId]['subject_details']['lines'][0]['coa_name'])->toBe('Beban Operasional Zeta');

    expect($pendingById[$adhocItemId]['subject_details']['kind'])->toBe('GENERIC');
    expect($pendingById[$adhocItemId]['subject_details']['subject_type'])->toBe('PURCHASE_ORDER');
    expect($pendingById[$adhocItemId]['subject_details']['subject_reference'])->toBe('PO-ADHOC-01');

    $historyRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/approvals?tab=history')
        ->assertStatus(200);
    $legacyBank = collect($historyRes->json('items'))->firstWhere('id', $legacyBankItemId);
    expect($legacyBank)->not->toBeNull();
    expect($legacyBank['subject_details']['kind'])->toBe('SUPPLIER_BANK_CHANGE');
    expect($legacyBank['subject_details']['proposed_bank'])->toBeNull();
    expect($legacyBank['subject_details']['proposed_bank_missing'])->toBeTrue();
    expect($legacyBank['subject_details']['previous_bank']['bank_code'])->toBe('MANDIRI');
});
