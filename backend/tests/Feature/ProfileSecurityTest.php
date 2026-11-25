<?php

declare(strict_types=1);

use App\Services\Auth\TotpService;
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

it('supports self-service password update, POS PIN rotation, TA Online PIN reset with 24h cooling period, and 2FA activation', function (): void {
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Security Admin',
            'email' => 'sec.admin@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Security Test',
        ]);
    $signup->assertStatus(201);
    $tenantId = (string) $signup->json('tenant.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    // Configure initial Online PIN via onboarding step 1
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Security Test',
            'display_name' => 'Security Test',
            'slug' => 'pt-security-test',
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
            'auditor_email' => 'auditor@external-kap.co.id',
        ])
        ->assertStatus(200);

    // 1. Password change enforces strong admin policy
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/password', [
            'current_password' => 'StrongPass#2026',
            'new_password' => 'weakpass1',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'WEAK_ADMIN_PASSWORD');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/password', [
            'current_password' => 'StrongPass#2026',
            'new_password' => 'NewStrong#2026!',
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'password_updated');

    // 2. POS PIN rotation rejects weak PIN and increments pin_verifiers_version
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/pos-pin', [
            'current_password' => 'NewStrong#2026!',
            'new_pos_pin' => '123456',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'WEAK_PIN_REJECTED');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/pos-pin', [
            'current_password' => 'NewStrong#2026!',
            'new_pos_pin' => '592841',
        ])
        ->assertStatus(200)
        ->assertJsonPath('pin_verifiers_version', 2);

    // 3. TA Online PIN change (no cooling) vs reset (triggers 24-hour cooling period)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/online-pin', [
            'mode' => 'change',
            'current_pin' => '739154',
            'new_online_pin' => '847261',
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'online_pin_updated')
        ->assertJsonPath('pin_cooling_active', false);

    $resetRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/online-pin', [
            'mode' => 'reset',
            'current_password' => 'NewStrong#2026!',
            'new_online_pin' => '916382',
        ]);
    $resetRes->assertStatus(200)
        ->assertJsonPath('status', 'online_pin_reset')
        ->assertJsonPath('pin_cooling_active', true);

    expect($resetRes->json('pin_cooling_ends_at'))->not->toBeNull();

    // 4. 2FA TOTP setup & enablement
    $setup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/setup');
    $setup->assertStatus(200);

    $secret = (string) $setup->json('secret');
    expect($setup->json('recovery_codes'))->toHaveCount(10);

    $validCode = app(TotpService::class)->generateCode($secret);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/mfa/enable', [
            'code' => $validCode,
        ])
        ->assertStatus(200)
        ->assertJsonPath('is_mfa_enabled', true);

    // Confirm /api/auth/me reflects 2FA enabled + active 24h PIN cooling
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.is_mfa_enabled', true)
        ->assertJsonPath('tenant.is_pin_cooling_active', true);

    // Confirm audit events persisted
    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->pluck('event_type')
        ->all();

    expect($events)->toContain(
        'PASSWORD_CHANGED',
        'POS_PIN_ROTATED',
        'ONLINE_PIN_CHANGED',
        'ONLINE_PIN_RESET_COOLING_STARTED',
        'MFA_ENABLED',
    );
});
