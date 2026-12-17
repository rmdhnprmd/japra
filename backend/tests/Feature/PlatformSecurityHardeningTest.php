<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function createPlatformBearerForHardeningTest(string $role, string $email): array
{
    $userId = RlsAndSodTestHarness::uuid7();
    $plainToken = Str::random(48);

    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $userId,
        'full_name' => "Operator {$role}",
        'email' => $email,
        'password_hash' => Hash::make('PlatformMaster#99'),
        'platform_role' => $role,
        'is_mfa_enabled' => true,
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_platform_auth')->table('platform_personal_access_tokens')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'platform_user_id' => $userId,
        'name' => 'test-token',
        'token' => hash('sha256', $plainToken),
        'abilities' => json_encode(['*']),
        'expires_at' => now()->addHours(2),
    ]);

    return [$userId, ['Authorization' => "Bearer {$plainToken}"]];
}

it('consumes Platform Admin recovery codes atomically in DB and supports MFA-verified regeneration (L2-AUTH-02)', function (): void {
    $totp = app(TotpService::class);
    $secret = $totp->generateSecret();
    $plainCodes = $totp->generateRecoveryCodes(10);
    $hashedCodes = $totp->hashRecoveryCodes($plainCodes);
    $platformUserId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $platformUserId,
        'full_name' => 'Recovery Operator',
        'email' => 'recovery@japra.com',
        'password_hash' => Hash::make('PlatformMaster#99'),
        'platform_role' => 'SUPER_ADMIN',
        'is_mfa_enabled' => true,
        'mfa_secret' => $secret,
        'mfa_recovery_codes' => json_encode($hashedCodes, JSON_THROW_ON_ERROR),
        'status' => 'ACTIVE',
    ]);

    $usedCode = $plainCodes[0];

    // 1. Login using backup recovery code succeeds and persists remaining 9 codes
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'recovery@japra.com',
            'password' => 'PlatformMaster#99',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'platform_mfa_required');

    $verify1 = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $usedCode,
            'is_backup_code' => true,
        ]);
    $verify1->assertOk()
        ->assertJsonPath('status', 'authenticated')
        ->assertJsonPath('remaining_recovery_codes', 9);

    $storedAfterUse = json_decode(
        (string) DB::connection('pgsql_super_admin')
            ->table('platform_users')
            ->where('id', $platformUserId)
            ->value('mfa_recovery_codes'),
        true,
        512,
        JSON_THROW_ON_ERROR,
    );
    expect($storedAfterUse)->toHaveCount(9);

    // 2. Replaying the exact same recovery code on a second login attempt MUST fail
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'recovery@japra.com',
            'password' => 'PlatformMaster#99',
        ])
        ->assertOk();

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $usedCode,
            'is_backup_code' => true,
        ])
        ->assertStatus(401)
        ->assertJsonPath('code', 'INVALID_MFA_CODE');

    // Authenticate with TOTP so session is active for regeneration
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $totp->generateCode($secret),
        ])
        ->assertOk();

    // 3. Regeneration requires valid current_password + valid TOTP code
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/recovery-codes/regenerate', [
            'current_password' => 'WrongPassword#99',
            'code' => $totp->generateCode($secret),
        ])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'INVALID_CURRENT_PASSWORD');

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/recovery-codes/regenerate', [
            'current_password' => 'PlatformMaster#99',
            'code' => '000000',
        ])
        ->assertUnprocessable()
        ->assertJsonPath('code', 'INVALID_MFA_CODE');

    $regen = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/recovery-codes/regenerate', [
            'current_password' => 'PlatformMaster#99',
            'code' => $totp->generateCode($secret),
        ]);
    $regen->assertOk()
        ->assertJsonPath('status', 'recovery_codes_regenerated')
        ->assertJsonPath('remaining_recovery_codes', 10);

    $newCodes = $regen->json('recovery_codes');
    expect($newCodes)->toHaveCount(10);

    $auditLogged = DB::connection('pgsql_super_admin')
        ->table('platform_audit_logs')
        ->where('platform_user_id', $platformUserId)
        ->where('action', 'PLATFORM_MFA_RECOVERY_CODES_REGENERATED')
        ->exists();
    expect($auditLogged)->toBeTrue();

    // 4. Old unused recovery code no longer works, new recovery code works once
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'recovery@japra.com',
            'password' => 'PlatformMaster#99',
        ])
        ->assertOk();

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $plainCodes[1],
            'is_backup_code' => true,
        ])
        ->assertStatus(401)
        ->assertJsonPath('code', 'INVALID_MFA_CODE');

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/verify', [
            'code' => $newCodes[0],
            'is_backup_code' => true,
        ])
        ->assertOk()
        ->assertJsonPath('remaining_recovery_codes', 9);
});

it('provisions new Platform Admins without MFA lockout, completes first-login TOTP setup, and enforces compliance route RBAC (L2-PLAT-01)', function (): void {
    [, $rootHeaders] = createPlatformBearerForHardeningTest('SUPER_ADMIN', 'root.provision@japra.com');
    [, $supportHeaders] = createPlatformBearerForHardeningTest('PLATFORM_SUPPORT', 'support.rbac@japra.com');
    [, $billingHeaders] = createPlatformBearerForHardeningTest('OPS_BILLING', 'billing.rbac@japra.com');
    [, $editorHeaders] = createPlatformBearerForHardeningTest('CONTENT_EDITOR', 'editor.rbac@japra.com');

    // 1. Create new Platform Admin -> is_mfa_enabled starts false (no permanent lockout)
    $created = $this->withHeaders($rootHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/admins', [
            'full_name' => 'New Compliance Officer',
            'email' => 'new.compliance@japra.com',
            'password' => 'CompliancePass#2026',
            'platform_role' => 'COMPLIANCE_OFFICER',
        ]);
    $created->assertCreated()
        ->assertJsonPath('platform_admin.is_mfa_enabled', false);
    $newAdminId = (string) $created->json('platform_admin.id');

    // 2. First login triggers platform_mfa_setup_required (not 403 lockout)
    $this->flushHeaders();
    $login1 = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'new.compliance@japra.com',
            'password' => 'CompliancePass#2026',
        ]);
    $login1->assertOk()
        ->assertJsonPath('status', 'platform_mfa_setup_required')
        ->assertJsonPath('setup.platform_role', 'COMPLIANCE_OFFICER');

    $setupSecret = (string) $login1->json('setup.totp_secret');
    expect($setupSecret)->not->toBeEmpty()
        ->and($login1->json('setup.recovery_codes'))->toHaveCount(10);

    // 3. Cannot access protected platform routes before completing MFA activation
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->getJson('https://admin.japra.com/api/platform/auth/me')
        ->assertStatus(401);

    // 4. Invalid TOTP fails activation
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/activate', [
            'code' => '000000',
        ])
        ->assertStatus(401)
        ->assertJsonPath('code', 'INVALID_MFA_CODE');

    // 5. Valid TOTP completes MFA activation, persists secret + 10 hashed codes, and authenticates session
    $totp = app(TotpService::class);
    $activate = $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/mfa/activate', [
            'code' => $totp->generateCode($setupSecret),
        ]);
    $activate->assertOk()
        ->assertJsonPath('status', 'authenticated')
        ->assertJsonPath('platform_user.email', 'new.compliance@japra.com');

    $dbRow = DB::connection('pgsql_super_admin')
        ->table('platform_users')
        ->where('id', $newAdminId)
        ->first();
    expect($dbRow)->not->toBeNull()
        ->and((bool) $dbRow->is_mfa_enabled)->toBeTrue()
        ->and((string) $dbRow->mfa_secret)->toBe($setupSecret)
        ->and(json_decode((string) $dbRow->mfa_recovery_codes, true, 512, JSON_THROW_ON_ERROR))->toHaveCount(10);

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->getJson('https://admin.japra.com/api/platform/auth/me')
        ->assertOk()
        ->assertJsonPath('platform_user.is_mfa_enabled', true)
        ->assertJsonPath('platform_user.remaining_recovery_codes', 10);

    // 6. Subsequent login goes through standard platform_mfa_required challenge
    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/login', [
            'email' => 'new.compliance@japra.com',
            'password' => 'CompliancePass#2026',
        ])
        ->assertOk()
        ->assertJsonPath('status', 'platform_mfa_required');

    // 7. Log out cookie session, then verify period reopen route rejects non-SUPER_ADMIN/COMPLIANCE_OFFICER at route middleware (403 PLATFORM_ROLE_FORBIDDEN)
    $this->flushHeaders()
        ->withHeaders(['Host' => 'admin.japra.com'])
        ->postJson('https://admin.japra.com/api/platform/auth/logout')
        ->assertOk();

    $fakePeriodId = RlsAndSodTestHarness::uuid7();
    foreach ([$supportHeaders, $billingHeaders, $editorHeaders] as $disallowedHeaders) {
        $this->flushHeaders()
            ->withHeaders($disallowedHeaders)
            ->postJson("https://admin.japra.com/api/platform/compliance/period-reopens/{$fakePeriodId}/decide", [])
            ->assertForbidden()
            ->assertJsonPath('error', 'PLATFORM_ROLE_FORBIDDEN');
    }

    // Allowed role (COMPLIANCE_OFFICER) passes route middleware and reaches controller validation (422, not 403)
    [, $complianceHeaders] = createPlatformBearerForHardeningTest('COMPLIANCE_OFFICER', 'compliance.rbac@japra.com');
    $this->flushHeaders()
        ->withHeaders($complianceHeaders)
        ->postJson("https://admin.japra.com/api/platform/compliance/period-reopens/{$fakePeriodId}/decide", [])
        ->assertUnprocessable();
});
