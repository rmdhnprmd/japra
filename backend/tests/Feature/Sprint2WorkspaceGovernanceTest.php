<?php

declare(strict_types=1);

use App\Services\Rbac\PermissionCatalog;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * Helper to sign up, authenticate, and finish minimal workspace setup (unit + branch + TA Online PIN).
 *
 * @return array{tenant_id: string, user_id: string, unit_id: string, branch_id: string}
 */
function bootstrapWorkspaceTenant(
    mixed $test,
    string $email,
    string $company,
    string $tier = 'BUSINESS',
    string $entityType = 'PT',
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

it('returns enriched WorkspaceContext on /api/auth/me and enforces workspace lifecycle status guards', function (): void {
    ['tenant_id' => $tenantId, 'unit_id' => $unitId] = bootstrapWorkspaceTenant(
        $this,
        'owner@alpha-context.co.id',
        'PT Alpha Context',
        'BUSINESS',
    );

    $me = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me');

    $me->assertStatus(200)
        ->assertJsonPath('user.is_tenant_admin', true)
        ->assertJsonPath('user.has_online_pin', true)
        ->assertJsonPath('tenant.subscription_tier', 'BUSINESS')
        ->assertJsonPath('tenant.quotas.max_business_units', 3)
        ->assertJsonPath('tenant.quotas.max_branches', 9)
        ->assertJsonPath('tenant.quotas.can_create_custom_roles', true)
        ->assertJsonPath('organization.ddns.can_branch_transfer', false);

    expect($me->json('user.permissions'))->toContain('workspace.units.manage')
        ->and($me->json('user.task_markers'))->toContain('Configure', 'Approve', 'View');

    // Suspended Read-Only: GET succeeds, POST mutating workspace is blocked with SUBSCRIPTION_READ_ONLY_TA
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'SUSPENDED_READ_ONLY']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/units')
        ->assertStatus(200);

    $blockedWrite = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Blocked Unit',
            'unit_type' => 'RETAIL',
        ]);
    $blockedWrite->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUBSCRIPTION_READ_ONLY_TA')
        ->assertJsonPath('response_category', 'BLOCK');

    // Hard Suspended: TA can still access Units/Branches (4 recovery routes), blocked from Roles/Members
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['status' => 'HARD_SUSPENDED']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/units')
        ->assertStatus(200);

    $hardBlocked = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');
    $hardBlocked->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUBSCRIPTION_HARD_SUSPENDED');

    // Verify pgsql_audit recorded both blocks even though requests returned 403
    $auditCodes = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'SOD_BLOCK')
        ->pluck('rule_code')
        ->all();

    expect($auditCodes)->toContain('SUBSCRIPTION_READ_ONLY_TA', 'SUBSCRIPTION_HARD_SUSPENDED');
});

it('enforces plan quotas, allowed unit types, and open-shift archive guards on Units & Branches', function (): void {
    ['tenant_id' => $tenantId, 'unit_id' => $unitId, 'branch_id' => $branchId, 'user_id' => $taUserId] = bootstrapWorkspaceTenant(
        $this,
        'owner@quota-test.co.id',
        'PT Quota Test',
        'BASIC',
    );

    // BASIC tier blocks MANUFACTURING unit type with MODULE_NOT_IN_PLAN
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Pabrik Terlarang',
            'unit_type' => 'MANUFACTURING',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'MODULE_NOT_IN_PLAN');

    // BASIC tier allows 2nd unit (SERVICES) and blocks 3rd unit (quota = 2)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Unit Jasa',
            'unit_type' => 'SERVICES',
        ])
        ->assertStatus(201);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Unit Ketiga',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'BUSINESS_UNIT_QUOTA_EXCEEDED');

    // BASIC tier blocks non-POS add-on module on branch creation
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'code' => 'BR-02',
            'name' => 'Cabang Kedua',
            'timezone' => 'Asia/Makassar',
            'active_modules' => ['POS', 'CRM'],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'MODULE_NOT_IN_PLAN');

    // Valid second branch activates DDNS Branch Transfer
    $branch2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'code' => 'BR-02',
            'name' => 'Cabang Kedua',
            'timezone' => 'Asia/Makassar',
            'active_modules' => ['POS'],
        ]);
    $branch2->assertStatus(201);
    $branch2Id = (string) $branch2->json('branch.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('organization.ddns.can_branch_transfer', true);

    // Single-branch Warehouse Staff must still receive can_branch_transfer = true without mutating visible branches
    $whsRoleId = DB::connection('pgsql_super_admin')->table('roles')
        ->where('tenant_id', $tenantId)
        ->where('code', 'WAREHOUSE_STAFF')
        ->value('id');
    $whsUser = App\Models\User::on('pgsql_super_admin')->create([
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Warehouse QA Check',
        'staff_id' => 'WHS-QUOTA-01',
        'username' => 'whs-quota-01',
        'password_hash' => Hash::make('Password123!'),
    ]);
    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'user_id' => $whsUser->id,
        'role_id' => $whsRoleId,
        'tenant_id' => $tenantId,
    ]);
    $this->actingAs($whsUser, 'web');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('organization.ddns.can_branch_transfer', true)
        ->assertJsonCount(1, 'organization.business_units.0.branches');

    $taUser = App\Models\User::on('pgsql_super_admin')->findOrFail($taUserId);
    $this->actingAs($taUser, 'web');

    // Seed an OPEN pos_shift on branch 2 and verify archiving branch 2 is blocked
    $deviceId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('pos_devices')->insert([
        'id' => $deviceId,
        'tenant_id' => $tenantId,
        'branch_id' => $branch2Id,
        'device_name' => 'POS-01',
        'device_fingerprint' => 'fp-branch-2',
        'device_public_key' => 'pub-key',
        'public_key_thumbprint' => 'thumb-1',
        'token_expires_at' => now()->addDays(7),
        'eoek_hash' => Hash::make('EOEK123456789012'),
    ]);
    DB::connection('pgsql_super_admin')->table('pos_shifts')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $tenantId,
        'branch_id' => $branch2Id,
        'device_id' => $deviceId,
        'cashier_user_id' => $taUserId,
        'client_generated_uuid' => RlsAndSodTestHarness::uuid7(),
        'status' => 'OPEN',
        'opened_at' => now(),
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branch2Id}", [
            'status' => 'ARCHIVED',
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'POS_REGISTER_STILL_OPEN');
});

it('enforces immutable built-in roles, 9 Task Markers, and Duplicate to Custom Role plan & permission guards', function (): void {
    ['tenant_id' => $tenantId] = bootstrapWorkspaceTenant(
        $this,
        'owner@roles-test.co.id',
        'PT Roles Test',
        'BASIC',
    );

    $rolesIndex = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles');

    $rolesIndex->assertStatus(200)
        ->assertJsonPath('can_create_custom_roles', false);

    expect($rolesIndex->json('task_markers'))->toBe(PermissionCatalog::TASK_MARKERS);

    $warehouseRole = collect($rolesIndex->json('roles'))->firstWhere('code', 'WAREHOUSE_STAFF');
    expect($warehouseRole)->not->toBeNull();

    // Built-in role cannot be modified or deleted
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/roles/{$warehouseRole['id']}", ['name' => 'Hacked'])
        ->assertStatus(403)
        ->assertJsonPath('code', 'BUILT_IN_ROLE_IMMUTABLE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/workspace/roles/{$warehouseRole['id']}")
        ->assertStatus(403)
        ->assertJsonPath('code', 'BUILT_IN_ROLE_IMMUTABLE');

    // BASIC tier blocked from duplicating custom role
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/roles/duplicate', [
            'base_role_code' => 'WAREHOUSE_STAFF',
            'name' => 'Senior Warehouse',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'MODULE_NOT_IN_PLAN');

    // Upgrade to BUSINESS -> reject tenant-exclusive permissions on custom branch role
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['subscription_tier' => 'BUSINESS']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/roles/duplicate', [
            'base_role_code' => 'WAREHOUSE_STAFF',
            'name' => 'Illegal Billing Staff',
            'permission_codes' => ['inventory.view', 'workspace.billing.manage'],
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'TENANT_LEVEL_PERMISSION_FORBIDDEN');

    // Valid custom role duplication + update + delete
    $dup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/roles/duplicate', [
            'base_role_code' => 'WAREHOUSE_STAFF',
            'name' => 'Senior Warehouse',
            'permission_codes' => ['dashboard.view', 'inventory.view', 'inventory.receive_stock', 'inventory.export'],
        ]);
    $dup->assertStatus(201)
        ->assertJsonPath('role.is_built_in', false)
        ->assertJsonPath('role.base_built_in_code', 'WAREHOUSE_STAFF');

    $customRoleId = (string) $dup->json('role.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/roles/{$customRoleId}", [
            'name' => 'Lead Warehouse',
            'permission_codes' => ['dashboard.view', 'inventory.view', 'inventory.stock_opname'],
        ])
        ->assertStatus(200)
        ->assertJsonPath('role.name', 'Lead Warehouse');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson("https://app.japra.com/api/workspace/roles/{$customRoleId}")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deleted');
});

it('enforces 5-step Member Registration, SoD conflicts, global email uniqueness, Move User Pre-Check Guard, Deactivate claim guard, and Deputy Approver', function (): void {
    ['tenant_id' => $tenantId, 'unit_id' => $unitId, 'branch_id' => $branch1Id] = bootstrapWorkspaceTenant(
        $this,
        'owner@members-test.co.id',
        'PT Members Test',
        'BUSINESS',
        'PT',
        'STRICT',
    );

    // Add second branch for Move User testing
    $branch2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/branches', [
            'business_unit_id' => $unitId,
            'code' => 'BR-02',
            'name' => 'Cabang Bandung',
            'timezone' => 'Asia/Jakarta',
        ]);
    $branch2->assertStatus(201);
    $branch2Id = (string) $branch2->json('branch.id');

    // Step 3: Evaluate BRANCH_MANAGER + CASHIER under STRICT -> BLOCKED
    $eval = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members/evaluate-roles', [
            'role_codes' => ['BRANCH_MANAGER', 'CASHIER'],
        ]);
    $eval->assertStatus(200)
        ->assertJsonPath('status', 'BLOCKED')
        ->assertJsonPath('has_blocking_conflict', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Conflict User',
            'branch_id' => $branch1Id,
            'role_codes' => ['BRANCH_MANAGER', 'CASHIER'],
            'credential_method' => 'EMAIL',
            'email' => 'conflict@members-test.co.id',
            'password' => 'Staff1234',
        ])
        ->assertStatus(403)
        ->assertJsonPath('code', 'SOD_ROLE_COMBINATION_BLOCKED');

    // Direct Staff ID rejected for ACCOUNTANT, allowed for CASHIER with one-time credential slip
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Akuntan Non-Email',
            'branch_id' => $branch1Id,
            'role_codes' => ['ACCOUNTANT'],
            'credential_method' => 'DIRECT_STAFF_ID',
            'staff_id' => 'ACC-01',
            'password' => 'Staff1234',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'DIRECT_STAFF_ID_RESTRICTED');

    $cashierRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Siti Kasir',
            'branch_id' => $branch1Id,
            'role_codes' => ['CASHIER'],
            'credential_method' => 'DIRECT_STAFF_ID',
            'staff_id' => 'KSR-01',
            'password' => 'Kasir2026',
            'pos_pin' => '482910',
        ]);
    $cashierRes->assertStatus(201)
        ->assertJsonPath('credential_slip.staff_id', 'KSR-01')
        ->assertJsonPath('credential_slip.initial_pos_pin', '482910');
    $cashierId = (string) $cashierRes->json('member.id');

    // Register Branch Manager with email (also used to test global email uniqueness & Deputy)
    $bmRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Budi Manajer',
            'branch_id' => $branch1Id,
            'role_codes' => ['BRANCH_MANAGER'],
            'credential_method' => 'EMAIL',
            'email' => 'budi.bm@members-test.co.id',
            'password' => 'Manager2026',
            'pos_pin' => '839201',
        ]);
    $bmRes->assertStatus(201);
    $bmId = (string) $bmRes->json('member.id');

    // Duplicate email within same or across tenants -> 409 EMAIL_ALREADY_REGISTERED_GLOBALLY
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Budi Duplikat',
            'branch_id' => $branch1Id,
            'role_codes' => ['ACCOUNTANT'],
            'credential_method' => 'EMAIL',
            'email' => 'budi.bm@members-test.co.id',
            'password' => 'Account2026',
        ])
        ->assertStatus(409)
        ->assertJsonPath('rule_code', 'EMAIL_ALREADY_REGISTERED_GLOBALLY');

    // Pre-Check Guard: OPEN pos_shift blocks Move User
    $deviceId = RlsAndSodTestHarness::uuid7();
    $shiftId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('pos_devices')->insert([
        'id' => $deviceId,
        'tenant_id' => $tenantId,
        'branch_id' => $branch1Id,
        'device_name' => 'POS-HQ',
        'device_fingerprint' => 'fp-hq-01',
        'device_public_key' => 'pub-key',
        'public_key_thumbprint' => 'thumb-hq',
        'token_expires_at' => now()->addDays(7),
        'eoek_hash' => Hash::make('EOEK123456789012'),
    ]);
    DB::connection('pgsql_super_admin')->table('pos_shifts')->insert([
        'id' => $shiftId,
        'tenant_id' => $tenantId,
        'branch_id' => $branch1Id,
        'device_id' => $deviceId,
        'cashier_user_id' => $cashierId,
        'client_generated_uuid' => RlsAndSodTestHarness::uuid7(),
        'status' => 'OPEN',
        'opened_at' => now(),
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$cashierId}/move-preview")
        ->assertStatus(200)
        ->assertJsonPath('can_move', false)
        ->assertJsonPath('blockers.0.code', 'POS_REGISTER_STILL_OPEN');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$cashierId}/move", [
            'destination_branch_id' => $branch2Id,
            'online_pin' => '739154',
        ])
        ->assertStatus(409)
        ->assertJsonPath('code', 'POS_REGISTER_STILL_OPEN');

    // Close shift -> Move User succeeds with valid Online PIN and bumps context_version
    DB::connection('pgsql_super_admin')->table('pos_shifts')
        ->where('id', $shiftId)
        ->update(['status' => 'CLOSED', 'closed_at' => now()]);

    $moveOk = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$cashierId}/move", [
            'destination_branch_id' => $branch2Id,
            'online_pin' => '739154',
        ]);
    $moveOk->assertStatus(200)
        ->assertJsonPath('status', 'moved')
        ->assertJsonPath('destination_branch_id', $branch2Id)
        ->assertJsonPath('context_version', 2);

    // Open employee_shortage_claims blocks deactivation (PRD 14 & rc27)
    $claimId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('employee_shortage_claims')->insert([
        'id' => $claimId,
        'tenant_id' => $tenantId,
        'branch_id' => $branch2Id,
        'employee_user_id' => $cashierId,
        'source_type' => 'SHIFT_VARIANCE',
        'source_reference_id' => $shiftId,
        'total_claim_amount' => '150000.0000',
        'deducted_amount' => '0.0000',
        'remaining_balance' => '150000.0000',
        'status' => 'OPEN',
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$cashierId}/deactivate")
        ->assertStatus(409)
        ->assertJsonPath('code', 'OPEN_SHORTAGE_CLAIM_EXISTS');

    // Settle claim -> Deactivate succeeds
    DB::connection('pgsql_super_admin')->table('employee_shortage_claims')
        ->where('id', $claimId)
        ->update(['remaining_balance' => '0.0000', 'status' => 'FULLY_SETTLED']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$cashierId}/deactivate")
        ->assertStatus(200)
        ->assertJsonPath('status', 'deactivated');

    // Deputy Approver: appoint Branch Manager, verify Deputy sees deputy context in /api/auth/me & is blocked from /api/workspace/*
    $deputyRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/deputies', [
            'deputy_user_id' => $bmId,
            'starts_at' => now()->subMinute()->toIso8601String(),
            'ends_at' => now()->addDays(5)->toIso8601String(),
            'grant_payroll_final' => false,
            'grant_bank_settlement' => false,
            'online_pin' => '739154',
        ]);
    $deputyRes->assertStatus(201)
        ->assertJsonPath('deputy_assignment.grant_payroll_final', false);

    // Tenant Admin updates member work email (enforces global 1 Email = 1 Tenant & logs MEMBER_EMAIL_UPDATED)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/members/{$bmId}", [
            'email' => 'owner@members-test.co.id',
        ])
        ->assertStatus(409)
        ->assertJsonPath('rule_code', 'EMAIL_ALREADY_REGISTERED_GLOBALLY');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/members/{$bmId}", [
            'email' => '  Budi.Manager@members-test.co.id  ',
            'phone_number' => '  081299887766  ',
        ])
        ->assertStatus(200)
        ->assertJsonPath('member.email', 'budi.manager@members-test.co.id')
        ->assertJsonPath('member.phone_number', '081299887766');

    $membersAfterUpdate = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/members')
        ->assertStatus(200)
        ->json('members');
    $updatedBm = collect($membersAfterUpdate)->firstWhere('id', $bmId);
    expect($updatedBm['phone_number'] ?? null)->toBe('081299887766');

    // Log out TA and sign in as Deputy Branch Manager using the updated email
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout')
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'budi.manager@members-test.co.id',
            'password' => 'Manager2026',
        ])
        ->assertStatus(200);

    $deputyMe = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me');
    $deputyMe->assertStatus(200)
        ->assertJsonPath('user.is_tenant_admin', false)
        ->assertJsonPath('deputy.grant_payroll_final', false);

    // Deputy MUST be blocked from exclusive Tenant Admin /api/workspace/* routes (PRD 02 §5.2 item 3)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/members')
        ->assertStatus(403)
        ->assertJsonPath('error', 'TENANT_ADMIN_REQUIRED');
});

it('enforces strict cross-tenant FORCE RLS isolation across Workspace Governance endpoints', function (): void {
    ['unit_id' => $unitA, 'branch_id' => $branchA] = bootstrapWorkspaceTenant(
        $this,
        'owner@tenant-a-rls.co.id',
        'PT Tenant A RLS',
        'BUSINESS',
    );

    $memberA = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Rahasia Tenant A',
            'branch_id' => $branchA,
            'role_codes' => ['ACCOUNTANT'],
            'credential_method' => 'EMAIL',
            'email' => 'akuntan@tenant-a-rls.co.id',
            'password' => 'Account2026',
        ]);
    $memberA->assertStatus(201);
    $memberAId = (string) $memberA->json('member.id');

    // Switch session to Tenant B
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout')
        ->assertStatus(200);

    ['branch_id' => $branchB] = bootstrapWorkspaceTenant(
        $this,
        'owner@tenant-b-rls.co.id',
        'PT Tenant B RLS',
        'BUSINESS',
    );

    // Tenant B cannot see Tenant A's units or members
    $unitsB = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/units')
        ->assertStatus(200);
    expect(collect($unitsB->json('business_units'))->pluck('id')->all())->not->toContain($unitA);

    $membersB = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/members')
        ->assertStatus(200);
    expect(collect($membersB->json('members'))->pluck('id')->all())->not->toContain($memberAId);

    // Tenant B attempting to mutate Tenant A's branch or member gets 404 (RLS hides rows)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branchA}", ['name' => 'Pwned'])
        ->assertStatus(404);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/workspace/members/{$memberAId}/deactivate")
        ->assertStatus(404);

    // Tenant B attempting to invite Tenant A's email gets neutral 409 EMAIL_ALREADY_REGISTERED_GLOBALLY
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Probe Email',
            'branch_id' => $branchB,
            'role_codes' => ['ACCOUNTANT'],
            'credential_method' => 'EMAIL',
            'email' => 'akuntan@tenant-a-rls.co.id',
            'password' => 'Account2026',
        ])
        ->assertStatus(409)
        ->assertJsonPath('rule_code', 'EMAIL_ALREADY_REGISTERED_GLOBALLY');
});

