<?php

declare(strict_types=1);

use App\Mail\AuditorRotationNoticeMail;
use App\Mail\AuditorVerificationMail;
use App\Mail\PasswordResetMail;
use App\Models\User;
use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
    $this->flushHeaders();
});

function createSignedUpTenantAdmin(object $test, string $email, string $company): array
{
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Tenant Owner',
            'email' => $email,
            'password' => 'StrongPass#2026',
            'company_name' => $company,
            'selected_plan_intent' => 'business',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    return [
        'tenant_id' => (string) $signup->json('tenant.id'),
        'user_id' => (string) $signup->json('user.id'),
    ];
}

it('completes Forgot & Reset Password end-to-end with Mailable dispatch, PasswordPolicy, single-use token, and session revocation (L2-AUTH-01)', function (): void {
    Mail::fake();

    $ctx = createSignedUpTenantAdmin($this, 'reset.owner@japratest.co.id', 'PT Reset Flow');

    // Create a Sanctum Bearer token & DB session row on the user to verify revocation
    $bearerToken = RlsAndSodTestHarness::runAsRole('pgsql_write', $ctx['tenant_id'], function () use ($ctx): string {
        $user = User::on('pgsql_write')->findOrFail($ctx['user_id']);

        return $user->createToken('existing-device')->plainTextToken;
    });
    DB::connection('pgsql_write')->table('sessions')->insert([
        'id' => 'stale_sess_'.$ctx['user_id'],
        'user_id' => $ctx['user_id'],
        'ip_address' => '127.0.0.1',
        'user_agent' => 'PestTest',
        'payload' => base64_encode('test'),
        'last_activity' => time(),
    ]);
    $preResetIssuedAt = microtime(true);

    // 1. Unknown email returns identical neutral 200 without sending email (anti-enumeration)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/forgot-password', [
            'email' => 'nobody@unknown-company.co.id',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'reset_link_dispatched')
        ->assertJsonPath('expires_in_minutes', 30);

    Mail::assertNothingSent();

    // 2. Active user receives PasswordResetMail with raw token in URL while DB stores SHA-256 hash
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/forgot-password', [
            'email' => 'RESET.OWNER@japratest.co.id',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'reset_link_dispatched')
        ->assertJsonPath('sent_to', 'reset.owner@japratest.co.id');

    $rawToken = '';
    Mail::assertSent(PasswordResetMail::class, function (PasswordResetMail $mail) use (&$rawToken): bool {
        $query = parse_url($mail->resetUrl, PHP_URL_QUERY) ?? '';
        parse_str((string) $query, $params);
        $rawToken = (string) ($params['token'] ?? '');

        return $mail->hasTo('reset.owner@japratest.co.id')
            && $mail->expiresInMinutes === 30
            && strlen($rawToken) === 64
            && ($params['email'] ?? '') === 'reset.owner@japratest.co.id';
    });

    $storedHash = (string) DB::connection('pgsql_write')
        ->table('password_reset_tokens')
        ->where('email', 'reset.owner@japratest.co.id')
        ->value('token');
    expect($storedHash)->toBe(hash('sha256', $rawToken))
        ->and($storedHash)->not->toBe($rawToken);

    // 3. Invalid token is rejected
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'reset.owner@japratest.co.id',
            'token' => str_repeat('a', 64),
            'password' => 'BrandNewPass#2026',
            'password_confirmation' => 'BrandNewPass#2026',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_OR_EXPIRED_RESET_TOKEN');

    // 4. Weak admin password is rejected BEFORE consuming token
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'reset.owner@japratest.co.id',
            'token' => $rawToken,
            'password' => 'weakpass12',
            'password_confirmation' => 'weakpass12',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'WEAK_ADMIN_PASSWORD');

    expect(DB::connection('pgsql_write')->table('password_reset_tokens')->where('email', 'reset.owner@japratest.co.id')->exists())->toBeTrue();

    // 5. Valid reset succeeds, consumes token, revokes old cookie session & Sanctum token
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'reset.owner@japratest.co.id',
            'token' => $rawToken,
            'password' => 'BrandNewPass#2026',
            'password_confirmation' => 'BrandNewPass#2026',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'password_reset_completed');

    // Replay of same token fails
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'reset.owner@japratest.co.id',
            'token' => $rawToken,
            'password' => 'AnotherPass#2026',
            'password_confirmation' => 'AnotherPass#2026',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_OR_EXPIRED_RESET_TOKEN');

    // Previous DB sessions & Sanctum Bearer token are revoked (401)
    expect(
        DB::connection('pgsql_write')->table('sessions')->where('user_id', $ctx['user_id'])->exists()
    )->toBeFalse();

    $staleUser = RlsAndSodTestHarness::runAsRole('pgsql_write', $ctx['tenant_id'], function () use ($ctx): User {
        return User::on('pgsql_write')->with(['roles', 'branch', 'tenant'])->findOrFail($ctx['user_id']);
    });

    $this->actingAs($staleUser, 'web')
        ->withSession([
            'auth_tenant_id' => $ctx['tenant_id'],
            'auth_context_version' => 1,
            'auth_session_issued_at' => $preResetIssuedAt - 5.0,
            'tenant_last_activity_at' => now()->toIso8601String(),
        ])->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(401)
        ->assertJsonPath('error', 'SESSION_REVOKED');

    $this->flushHeaders();
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Authorization' => "Bearer {$bearerToken}",
    ])->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(401);

    // Old password no longer works; new password authenticates cleanly
    $this->flushHeaders();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'reset.owner@japratest.co.id',
            'password' => 'StrongPass#2026',
        ])
        ->assertStatus(401);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'reset.owner@japratest.co.id',
            'password' => 'BrandNewPass#2026',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'mfa_setup_required');

    // 6. Expired token (>30m) is rejected
    $expiredRaw = bin2hex(random_bytes(32));
    DB::connection('pgsql_write')->table('password_reset_tokens')->updateOrInsert(
        ['email' => 'reset.owner@japratest.co.id'],
        ['token' => hash('sha256', $expiredRaw), 'created_at' => now()->subMinutes(31)],
    );

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'reset.owner@japratest.co.id',
            'token' => $expiredRaw,
            'password' => 'ExpiredTry#2026',
            'password_confirmation' => 'ExpiredTry#2026',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_OR_EXPIRED_RESET_TOKEN');

    // Verify audit events
    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->pluck('event_type')
        ->all();
    expect($events)->toContain('PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED');
});

it('enforces TurnstileVerifier, granular auth rate limiters, and uniform PasswordPolicy on signup and platform admin creation (L2-AUTH-03)', function (): void {
    // 1. Uniform PasswordPolicy on Signup and Platform Admin creation
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Weak Signup',
            'email' => 'weak.signup@japratest.co.id',
            'password' => 'weakpassword12',
            'company_name' => 'PT Weak',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'WEAK_ADMIN_PASSWORD');

    $rootId = RlsAndSodTestHarness::uuid7();
    $rootToken = 'root_test_token_'.bin2hex(random_bytes(16));
    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $rootId,
        'full_name' => 'Root Policy Tester',
        'email' => 'root.policy@japra.com',
        'password_hash' => Hash::make('PlatformMaster#99'),
        'platform_role' => 'SUPER_ADMIN',
        'is_mfa_enabled' => true,
        'mfa_secret' => app(TotpService::class)->generateSecret(),
        'status' => 'ACTIVE',
    ]);
    DB::connection('pgsql_platform_auth')->table('platform_personal_access_tokens')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'platform_user_id' => $rootId,
        'name' => 'policy-test',
        'token' => hash('sha256', $rootToken),
        'abilities' => json_encode(['*']),
        'expires_at' => now()->addHour(),
    ]);

    $this->withHeaders([
        'Host' => 'admin.japra.com',
        'Authorization' => "Bearer {$rootToken}",
    ])->postJson('https://admin.japra.com/api/platform/system/admins', [
        'full_name' => 'Weak Platform Admin',
        'email' => 'weak.admin@japra.com',
        'password' => 'alllowercase1234',
        'platform_role' => 'OPS_BILLING',
    ])->assertStatus(422)
        ->assertJsonPath('code', 'WEAK_PLATFORM_PASSWORD');

    // 2. TurnstileVerifier enforced across all 6 public auth endpoints when configured
    config([
        'japra.enforce_turnstile_in_tests' => true,
        'services.turnstile.secret' => 'test_turnstile_secret',
    ]);
    Http::fake([
        'https://challenges.cloudflare.com/turnstile/v0/siteverify' => Http::response(['success' => true], 200),
    ]);

    $turnstileRoutes = [
        ['host' => 'app.japra.com', 'url' => 'https://app.japra.com/api/auth/signup', 'payload' => ['full_name' => 'A B', 'email' => 'a@b.co.id', 'password' => 'StrongPass#2026']],
        ['host' => 'app.japra.com', 'url' => 'https://app.japra.com/api/auth/login/email', 'payload' => ['email' => 'a@b.co.id', 'password' => 'StrongPass#2026']],
        ['host' => 'app.japra.com', 'url' => 'https://app.japra.com/api/auth/login/staff', 'payload' => ['tenant_slug' => 'slug', 'staff_id' => 'KASIR-01', 'credential_mode' => 'pos_pin', 'credential' => '654321']],
        ['host' => 'app.japra.com', 'url' => 'https://app.japra.com/api/auth/forgot-password', 'payload' => ['email' => 'a@b.co.id']],
        ['host' => 'app.japra.com', 'url' => 'https://app.japra.com/api/auth/reset-password', 'payload' => ['email' => 'a@b.co.id', 'token' => str_repeat('b', 64), 'password' => 'StrongPass#2026', 'password_confirmation' => 'StrongPass#2026']],
        ['host' => 'admin.japra.com', 'url' => 'https://admin.japra.com/api/platform/auth/login', 'payload' => ['email' => 'root.policy@japra.com', 'password' => 'PlatformMaster#99']],
    ];

    foreach ($turnstileRoutes as $route) {
        $this->flushHeaders();
        $this->withHeaders(['Host' => $route['host']])
            ->postJson($route['url'], $route['payload'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'TURNSTILE_VERIFICATION_FAILED');
    }

    // Valid Turnstile token passes TurnstileVerifier on /api/platform/auth/login
    $this->flushHeaders();
    $this->withHeaders([
        'Host' => 'admin.japra.com',
        'CF-Turnstile-Response' => 'valid_cf_turnstile_token',
    ])->postJson('https://admin.japra.com/api/platform/auth/login', [
        'email' => 'root.policy@japra.com',
        'password' => 'PlatformMaster#99',
    ])->assertStatus(200)
        ->assertJsonPath('status', 'platform_mfa_required');

    // 3. Granular rate limiters enforce 429 on signup, password-reset, mfa, handoff, and platform login
    Cache::flush();
    config([
        'japra.enforce_turnstile_in_tests' => false,
        'services.turnstile.secret' => '',
        'japra.rate_limits.auth_signup_per_hour' => 1,
        'japra.rate_limits.auth_password_reset_per_15m' => 1,
        'japra.rate_limits.auth_mfa_per_15m' => 1,
        'japra.rate_limits.auth_handoff_per_minute' => 1,
        'japra.rate_limits.auth_strict_per_minute' => 1,
    ]);

    $this->flushHeaders();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Rate Limit User',
            'email' => 'rl1@japratest.co.id',
            'password' => 'StrongPass#2026',
        ])->assertStatus(201);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Rate Limit User 2',
            'email' => 'rl2@japratest.co.id',
            'password' => 'StrongPass#2026',
        ])->assertStatus(429);

    Cache::flush();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/forgot-password', ['email' => 'missing@japra.com'])
        ->assertOk();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/forgot-password', ['email' => 'missing@japra.com'])
        ->assertStatus(429);

    Cache::flush();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'missing@japra.com',
            'token' => str_repeat('c', 64),
            'password' => 'StrongPass#2026',
            'password_confirmation' => 'StrongPass#2026',
        ])->assertStatus(422);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/reset-password', [
            'email' => 'missing@japra.com',
            'token' => str_repeat('c', 64),
            'password' => 'StrongPass#2026',
            'password_confirmation' => 'StrongPass#2026',
        ])->assertStatus(429);

    Cache::flush();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/mfa/verify', ['code' => '123456'])
        ->assertStatus(401);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/mfa/verify', ['code' => '123456'])
        ->assertStatus(429);

    Cache::flush();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', ['handoff_code' => 'hf_missing'])
        ->assertStatus(401);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', ['handoff_code' => 'hf_missing'])
        ->assertStatus(429);

    Cache::flush();
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'root.policy@japra.com',
            'password' => 'WrongPass#2026',
        ])->assertStatus(401);
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'root.policy@japra.com',
            'password' => 'WrongPass#2026',
        ])->assertStatus(429);
});

it('enforces 15-minute Tenant Admin idle timeout (401 SESSION_IDLE_TIMEOUT) and 2FA step-up re-auth for re-enrollment and reset (L2-AUTH-04)', function (): void {
    $ctx = createSignedUpTenantAdmin($this, 'idle.ta@japratest.co.id', 'PT Idle Guard');

    // Configure Online PIN & create a branch staff member for differential idle timeout test
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'LIGHT',
            'legal_name' => 'CV Idle Guard',
            'display_name' => 'Idle Guard',
            'slug' => 'cv-idle-guard',
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
            'auditor_email' => 'auditor@idle-kap.co.id',
        ])
        ->assertOk();

    // 1. Enable initial 2FA (no step-up needed on first enrollment)
    $setup1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup');
    $setup1->assertOk();
    $secret1 = (string) $setup1->json('secret');

    $totp = app(TotpService::class);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/enable', [
            'code' => $totp->generateCode($secret1),
        ])
        ->assertOk()
        ->assertJsonPath('is_mfa_enabled', true);

    // 2. Re-enrolling 2FA when already enabled MUST require step-up re-auth
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup', [])
        ->assertStatus(422)
        ->assertJsonPath('code', 'STEP_UP_REAUTH_REQUIRED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup', [
            'current_password' => 'WrongPassword#2026',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_CURRENT_PASSWORD');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup', [
            'online_pin' => '111111',
        ])
        ->assertStatus(403)
        ->assertJsonPath('code', 'INVALID_ONLINE_PIN');

    // Step-up with valid Online PIN succeeds & allows completing new TOTP enrollment
    $setup2 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup', [
            'online_pin' => '739154',
        ]);
    $setup2->assertOk();
    $secret2 = (string) $setup2->json('secret');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/enable', [
            'code' => $totp->generateCode($secret2),
        ])
        ->assertOk()
        ->assertJsonPath('is_mfa_enabled', true);

    // 3. Reset 2FA: Paid Tenant Admin blocked (403), Trial Tenant Admin allowed after password step-up
    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['status' => 'ACTIVE', 'subscription_tier' => 'BUSINESS']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/reset', [
            'current_password' => 'StrongPass#2026',
        ])
        ->assertStatus(403)
        ->assertJsonPath('code', 'MFA_MANDATORY_FOR_PAID_TENANT_ADMIN');

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $ctx['tenant_id'])
        ->update(['status' => 'TRIAL', 'subscription_tier' => 'TRIAL']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/reset', [
            'current_password' => 'StrongPass#2026',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'mfa_reset')
        ->assertJsonPath('is_mfa_enabled', false);

    // 4. Tenant Admin idle timeout (16 minutes > 15-minute config -> 401 SESSION_IDLE_TIMEOUT)
    $this->withSession([
        'auth_tenant_id' => $ctx['tenant_id'],
        'auth_context_version' => 1,
        'tenant_last_activity_at' => now()->subMinutes(16)->toIso8601String(),
    ])->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(401)
        ->assertJsonPath('error', 'SESSION_IDLE_TIMEOUT')
        ->assertJsonPath('code', 'SESSION_IDLE_TIMEOUT');

    // Audit log recorded SESSION_IDLE_TIMEOUT + step-up events
    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->pluck('event_type')
        ->all();
    expect($events)->toContain('SESSION_IDLE_TIMEOUT', 'MFA_REENROLL_INITIATED', 'MFA_STEP_UP_FAILED', 'MFA_RESET');

    // 5. Non-admin branch staff at 20 minutes idle (< 120m staff limit) remains active
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $staffId = RlsAndSodTestHarness::uuid7();

    RlsAndSodTestHarness::runAsRole('pgsql_write', $ctx['tenant_id'], function ($conn) use ($ctx, $buId, $branchId, $staffId): void {
        $conn->table('business_units')->insert([
            'id' => $buId,
            'tenant_id' => $ctx['tenant_id'],
            'name' => 'HQ BU',
            'unit_type' => 'RETAIL',
        ]);
        $conn->table('branches')->insert([
            'id' => $branchId,
            'tenant_id' => $ctx['tenant_id'],
            'business_unit_id' => $buId,
            'code' => 'HQ-1',
            'name' => 'Main Branch',
        ]);
        $warehouseRoleId = (string) $conn->table('roles')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('code', 'WAREHOUSE_STAFF')
            ->value('id');

        $conn->table('users')->insert([
            'id' => $staffId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $branchId,
            'full_name' => 'Budi Gudang',
            'staff_id' => 'GDG-99',
            'username' => 'gdg99',
            'password_hash' => Hash::make('StaffPass123'),
            'status' => 'ACTIVE',
        ]);
        $conn->table('role_user')->insert([
            'tenant_id' => $ctx['tenant_id'],
            'user_id' => $staffId,
            'role_id' => $warehouseRoleId,
        ]);
    });

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => 'cv-idle-guard',
            'staff_id' => 'GDG-99',
            'credential_mode' => 'password',
            'credential' => 'StaffPass123',
        ])
        ->assertOk();

    $this->withSession([
        'auth_tenant_id' => $ctx['tenant_id'],
        'auth_context_version' => 1,
        'tenant_last_activity_at' => now()->subMinutes(20)->toIso8601String(),
    ])->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertOk()
        ->assertJsonPath('user.id', $staffId);
});

it('dispatches outbound verification and rotation-notice emails in AuditorEmailService and verifies via signed link (L2-WKS-01)', function (): void {
    Mail::fake();

    $ctx = createSignedUpTenantAdmin($this, 'ta.wks@japratest.co.id', 'PT Auditor Mail');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => 'CV Auditor Mail',
            'display_name' => 'Auditor Mail',
            'slug' => 'cv-auditor-mail',
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    // 1. Register initial Auditor Email -> dispatches AuditorVerificationMail
    $reg = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'auditor1@kap-external.co.id',
        ]);
    $reg->assertOk()->assertJsonPath('auditor_email_status', 'PENDING_VERIFICATION');

    $signedUrl = '';
    Mail::assertSent(AuditorVerificationMail::class, function (AuditorVerificationMail $mail) use (&$signedUrl): bool {
        $signedUrl = $mail->verificationUrl;

        return $mail->hasTo('auditor1@kap-external.co.id')
            && $mail->mode === 'initial'
            && str_contains($mail->verificationUrl, '/api/public/workspace/auditor-email/verify');
    });

    // Tampered signature MUST fail with 403
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson($signedUrl.'&tamper=1')
        ->assertStatus(403)
        ->assertJsonPath('error', 'INVALID_OR_EXPIRED_VERIFICATION_LINK');

    // Valid signed verification link verifies auditor email (and replay fails)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson($signedUrl)
        ->assertOk()
        ->assertJsonPath('status', 'auditor_email_verified')
        ->assertJsonPath('data.auditor_email_status', 'VERIFIED')
        ->assertJsonPath('data.auditor_email', 'auditor1@kap-external.co.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson($signedUrl)
        ->assertStatus(422)
        ->assertJsonPath('error', 'NO_PENDING_AUDITOR_VERIFICATION');

    // 2. Enable MFA then initiate 72h Auditor Email rotation -> dispatches verification to new + notice to old
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $ctx['user_id'])
        ->update(['is_mfa_enabled' => true]);

    Mail::fake();

    $rot = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/controls/auditor-email', [
            'auditor_email' => 'auditor2@kap-external.co.id',
            'online_pin' => '739154',
        ]);
    $rot->assertOk()
        ->assertJsonPath('auditor_email_status', 'ROTATION_PENDING')
        ->assertJsonPath('auditor_pending_email', 'auditor2@kap-external.co.id');

    Mail::assertSent(AuditorVerificationMail::class, function (AuditorVerificationMail $mail): bool {
        return $mail->hasTo('auditor2@kap-external.co.id') && $mail->mode === 'rotation';
    });
    Mail::assertSent(AuditorRotationNoticeMail::class, function (AuditorRotationNoticeMail $mail): bool {
        return $mail->hasTo('auditor1@kap-external.co.id')
            && $mail->pendingAuditorEmail === 'auditor2@kap-external.co.id';
    });

    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->pluck('event_type')
        ->all();
    expect($events)->toContain('AUDITOR_VERIFICATION_EMAIL_DISPATCHED', 'AUDITOR_EMAIL_VERIFIED');
});
