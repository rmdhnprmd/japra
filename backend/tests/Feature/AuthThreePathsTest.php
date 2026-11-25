<?php

declare(strict_types=1);

use App\Services\Auth\BuiltInRoles;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

it('supports Path 1 Work Email signup, 1-email-1-tenant conflict, one-time handoff, Trial 2FA nudge/activation, and context_version guard', function (): void {
    // 1. Self-service Trial signup
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Budi Santoso',
            'email' => 'budi@kopinusantara.co.id',
            'phone_number' => '+6281234567890',
            'password' => 'StrongPass#2026',
            'company_name' => 'Kopi Nusantara',
            'selected_plan_intent' => 'business',
        ]);

    $signup->assertStatus(201)
        ->assertJsonPath('status', 'signup_completed')
        ->assertJsonPath('tenant.status', 'TRIAL');

    $handoffCode = (string) $signup->json('handoff_code');
    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');

    // 2. Duplicate email globally MUST fail with 409 EMAIL_ALREADY_REGISTERED_GLOBALLY
    $dupSignup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Clone User',
            'email' => 'BUDI@kopinusantara.co.id',
            'password' => 'StrongPass#2026',
        ]);
    $dupSignup->assertStatus(409)
        ->assertJsonPath('rule_code', 'EMAIL_ALREADY_REGISTERED_GLOBALLY');

    // 3. Exchange one-time handoff ticket (succeeds once, replay fails with 401)
    $exchange = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $handoffCode,
        ]);
    $exchange->assertStatus(200)
        ->assertJsonPath('status', 'authenticated')
        ->assertJsonPath('routing.destination_path', '/onboarding/step-1');

    $replay = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $handoffCode,
        ]);
    $replay->assertStatus(401);

    // 4. Incrementing users.context_version invalidates active session with 409 BRANCH_CONTEXT_CHANGED
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($userId): void {
        $conn->table('users')->where('id', $userId)->update(['context_version' => 2]);
    });

    $staleMe = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me');
    $staleMe->assertStatus(409)
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_CHANGED');

    // 5. Work Email login via app_auth_lookup -> Trial Soft-Nudge 2FA -> activate TOTP -> verify on next login
    $login = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'budi@kopinusantara.co.id',
            'password' => 'StrongPass#2026',
        ]);

    $login->assertStatus(200)
        ->assertJsonPath('status', 'mfa_setup_required')
        ->assertJsonPath('setup.mode', 'trial_soft_nudge');

    $totpSecret = (string) $login->json('setup.totp_secret');
    expect($login->json('setup.recovery_codes'))->toHaveCount(10);

    $totp = app(TotpService::class);
    $activate = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/mfa/activate', [
            'code' => $totp->generateCode($totpSecret),
        ]);
    $activate->assertStatus(200)
        ->assertJsonPath('status', 'authenticated');

    // Subsequent login now challenges 2FA
    $login2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'budi@kopinusantara.co.id',
            'password' => 'StrongPass#2026',
        ]);
    $login2->assertStatus(200)->assertJsonPath('status', 'mfa_required');

    $verify = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/mfa/verify', [
            'code' => $totp->generateCode($totpSecret),
        ]);
    $verify->assertStatus(200)->assertJsonPath('status', 'authenticated');
});

it('enforces Path 2 Staff ID / PIN login, composite rate-limit isolation, Hard Suspended block, and Cashier POS handoff', function (): void {
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $cashierId = RlsAndSodTestHarness::uuid7();
    $warehouseId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => 'CV Kopi Maju',
        'display_name' => 'Kopi Maju',
        'slug' => 'kopi-maju',
        'entity_type' => 'CV',
        'sod_profile' => 'STRICT',
        'status' => 'ACTIVE',
        'onboarding_completed_at' => now(),
    ]);

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($tenantId, $buId, $branchId, $cashierId, $warehouseId): void {
        $conn->table('business_units')->insert([
            'id' => $buId,
            'tenant_id' => $tenantId,
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
        ]);
        $conn->table('branches')->insert([
            'id' => $branchId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'code' => 'JKT-01',
            'name' => 'Outlet Sudirman',
        ]);
        $roleMap = BuiltInRoles::seedForTenant($tenantId);

        $conn->table('users')->insert([
            [
                'id' => $cashierId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Siti Kasir',
                'staff_id' => 'KASIR-01',
                'username' => 'kasir01',
                'password_hash' => Hash::make('KasirPass123'),
                'pos_pin_hash' => Hash::make('654321'),
                'status' => 'ACTIVE',
            ],
            [
                'id' => $warehouseId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Andi Gudang',
                'staff_id' => 'GDG-01',
                'username' => 'gudang01',
                'password_hash' => Hash::make('GudangPass123'),
                'pos_pin_hash' => null,
                'status' => 'ACTIVE',
            ],
        ]);

        $conn->table('role_user')->insert([
            ['tenant_id' => $tenantId, 'user_id' => $cashierId, 'role_id' => $roleMap['CASHIER']],
            ['tenant_id' => $tenantId, 'user_id' => $warehouseId, 'role_id' => $roleMap['WAREHOUSE_STAFF']],
        ]);
    });

    // 1. Pure Cashier login via POS PIN -> receives 60s handoff_code to pos.japra.com
    $cashierLogin = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => 'kopi-maju',
            'staff_id' => 'KASIR-01',
            'credential_mode' => 'pos_pin',
            'credential' => '654321',
        ]);

    $cashierLogin->assertStatus(200)
        ->assertJsonPath('status', 'authenticated')
        ->assertJsonPath('routing.role_label', 'POS Cashier');
    expect($cashierLogin->json('routing.handoff_code'))->toStartWith('hf_');

    // 2. Composite Rate Limiter: 5 failures on KASIR-01 lock KASIR-01 ONLY (GDG-01 from same IP succeeds!)
    RateLimiter::clear('auth:staff:'.sha1('kasir-01|kopi-maju|127.0.0.1'));
    for ($i = 0; $i < 5; $i++) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/login/staff', [
                'tenant_slug' => 'kopi-maju',
                'staff_id' => 'KASIR-01',
                'credential_mode' => 'pos_pin',
                'credential' => '000000',
            ])
            ->assertStatus(401);
    }

    $lockedCashier = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => 'kopi-maju',
            'staff_id' => 'KASIR-01',
            'credential_mode' => 'pos_pin',
            'credential' => '654321',
        ]);
    $lockedCashier->assertStatus(429)->assertJsonPath('code', 'RATE_LIMIT_EXCEEDED');

    // Warehouse staff from SAME IP still logs in cleanly -> /dashboard
    $warehouseLogin = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => 'kopi-maju',
            'staff_id' => 'gudang01',
            'credential_mode' => 'password',
            'credential' => 'GudangPass123',
        ]);
    $warehouseLogin->assertStatus(200)
        ->assertJsonPath('routing.destination_path', '/dashboard');

    // 3. Hard Suspended tenant blocks branch staff login with 403 SUBSCRIPTION_HARD_SUSPENDED
    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $tenantId)->update(['status' => 'HARD_SUSPENDED']);

    $blockedStaff = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => 'kopi-maju',
            'staff_id' => 'GDG-01',
            'credential_mode' => 'password',
            'credential' => 'GudangPass123',
        ]);
    $blockedStaff->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUBSCRIPTION_HARD_SUSPENDED');
});

it('isolates Path 3 Super Admin on admin.japra.com via app_platform_auth with mandatory 2FA, 15m idle lock, and audit log', function (): void {
    $totp = app(TotpService::class);
    $platformSecret = $totp->generateSecret();
    $platformUserId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $platformUserId,
        'full_name' => 'Root Operator',
        'email' => 'root@japra.com',
        'password_hash' => Hash::make('PlatformMaster#99'),
        'platform_role' => 'SUPER_ADMIN',
        'is_mfa_enabled' => true,
        'mfa_secret' => $platformSecret,
        'status' => 'ACTIVE',
    ]);

    // 1. Platform auth endpoint MUST reject requests coming from app.japra.com
    $wrongHost = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/platform/auth/login', [
            'email' => 'root@japra.com',
            'password' => 'PlatformMaster#99',
        ]);
    $wrongHost->assertStatus(403)
        ->assertJsonPath('error', 'PLATFORM_DOMAIN_ISOLATION_VIOLATION');

    // 2. Login on admin.japra.com requires mandatory 2FA (no skip)
    $step1 = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'root@japra.com',
            'password' => 'PlatformMaster#99',
        ]);
    $step1->assertStatus(200)
        ->assertJsonPath('status', 'platform_mfa_required')
        ->assertJsonPath('challenge.session_cookie_name', 'japra_admin_session');

    // 3. Verify 2FA establishes japra_admin_session & writes PLATFORM_LOGIN_SUCCESS to platform_audit_logs
    $step2 = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $totp->generateCode($platformSecret),
        ]);
    $step2->assertStatus(200)
        ->assertJsonPath('status', 'authenticated')
        ->assertJsonPath('platform_user.platform_role', 'SUPER_ADMIN');

    expect($step2->headers->get('X-Japra-Session-Cookie'))->toBe('japra_admin_session');

    $auditLogged = DB::connection('pgsql_super_admin')
        ->table('platform_audit_logs')
        ->where('platform_user_id', $platformUserId)
        ->where('action', 'PLATFORM_LOGIN_SUCCESS')
        ->exists();
    expect($auditLogged)->toBeTrue();

    // 4. Authenticated platform profile succeeds on admin.japra.com
    $me = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->getJson('https://admin.japra.com/api/platform/auth/me');
    $me->assertStatus(200)
        ->assertJsonPath('platform_user.email', 'root@japra.com');

    // 5. 15-minute idle timeout locks the platform session
    $locked = $this->withSession([
        'platform_user_id' => $platformUserId,
        'platform_mfa_verified_at' => now()->subMinutes(20)->toIso8601String(),
        'platform_last_activity_at' => now()->subMinutes(16)->toIso8601String(),
    ])
        ->withHeaders(['Host' => 'admin.japra.com'])
        ->getJson('https://admin.japra.com/api/platform/auth/me');

    $locked->assertStatus(401)
        ->assertJsonPath('error', 'PLATFORM_SESSION_LOCKED');
});

