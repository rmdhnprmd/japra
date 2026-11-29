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
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/request-changes", [
            'version' => 1,
            'decision_notes' => 'Lampirkan penawaran vendor pembanding.',
        ])
        ->assertStatus(200)
        ->assertJsonPath('item.status', 'REQUEST_CHANGES');

    // Purchasing resubmits #1 -> back to Tier 1 PENDING
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => $poTempPass,
    ])->assertStatus(200);

    $resub1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/resubmit", [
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

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/request-changes", [
            'version' => (int) $resub1->json('item.version'),
            'decision_notes' => 'Masih perlu revisi termin pembayaran.',
        ])
        ->assertStatus(200);

    // Purchasing resubmits #2 -> auto-escalated to Tier 2 TA with APPROVAL_RESUBMIT_LIMIT_ESCALATED!
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout')->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/login/email', [
        'email' => 'po.alpha@ptalpha.co.id',
        'password' => $poTempPass,
    ])->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$mediumId}/resubmit", [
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
