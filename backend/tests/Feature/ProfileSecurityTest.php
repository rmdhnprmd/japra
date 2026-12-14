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

    // 0. Self-service profile name update rejects empty/short names and logs PROFILE_NAME_UPDATED
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/name', [
            'full_name' => 'A',
        ])
        ->assertStatus(422);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/name', [
            'full_name' => '   Security Admin Updated   ',
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'profile_name_updated')
        ->assertJsonPath('full_name', 'Security Admin Updated');

    // 0b. Self-service avatar upload & removal
    $avatarImg = imagecreatetruecolor(64, 48);
    $blue = imagecolorallocate($avatarImg, 25, 118, 210);
    imagefilledrectangle($avatarImg, 0, 0, 63, 47, $blue);
    ob_start();
    imagepng($avatarImg);
    $avatarRawPng = ob_get_clean();
    unset($avatarImg);

    $avatarDataUrl = 'data:image/png;base64,'.base64_encode((string) $avatarRawPng);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/avatar', [
            'avatar_data_url' => 'not-a-valid-image',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_AVATAR_IMAGE');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/avatar', [
            'avatar_data_url' => $avatarDataUrl,
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'avatar_updated')
        ->assertJsonPath('has_avatar', true);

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

    // 5. Digital signature upload & deletion for signature-authorized roles
    $img = imagecreatetruecolor(80, 40);
    imagesavealpha($img, true);
    $black = imagecolorallocate($img, 10, 10, 10);
    imageline($img, 5, 30, 75, 10, $black);
    ob_start();
    imagepng($img);
    $rawPng = ob_get_clean();
    unset($img);

    $dataUrl = 'data:image/png;base64,'.base64_encode((string) $rawPng);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/profile/security/signature', [
            'signature_data_url' => $dataUrl,
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'signature_updated')
        ->assertJsonPath('has_signature', true);

    // Confirm /api/auth/me reflects updated name + avatar + 2FA enabled + active 24h PIN cooling + saved signature
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.full_name', 'Security Admin Updated')
        ->assertJsonPath('user.has_avatar', true)
        ->assertJsonPath('user.is_mfa_enabled', true)
        ->assertJsonPath('user.requires_signature', true)
        ->assertJsonPath('user.has_signature', true)
        ->assertJsonPath('tenant.is_pin_cooling_active', true);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/profile/security/avatar')
        ->assertStatus(200)
        ->assertJsonPath('status', 'avatar_removed')
        ->assertJsonPath('has_avatar', false);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/profile/security/signature')
        ->assertStatus(200)
        ->assertJsonPath('status', 'signature_removed')
        ->assertJsonPath('has_signature', false);

    // Confirm audit events persisted
    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->pluck('event_type')
        ->all();

    expect($events)->toContain(
        'PROFILE_NAME_UPDATED',
        'AVATAR_UPDATED',
        'AVATAR_REMOVED',
        'PASSWORD_CHANGED',
        'POS_PIN_ROTATED',
        'ONLINE_PIN_CHANGED',
        'ONLINE_PIN_RESET_COOLING_STARTED',
        'MFA_ENABLED',
        'SIGNATURE_UPDATED',
        'SIGNATURE_REMOVED',
    );
});

it('supports saving, validating, reading via /api/auth/me, and resetting custom quick navigation slots', function (): void {
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Quick Nav Admin',
            'email' => 'quicknav.admin@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT QuickNav Test',
        ]);
    $signup->assertStatus(201);
    $tenantId = (string) $signup->json('tenant.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    // Reject duplicate keys, invalid icons, and > 4 slots
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/profile/security/quick-nav', [
            'slots' => [
                ['key' => 'sales', 'icon' => 'sales'],
                ['key' => 'sales', 'icon' => 'trend'],
            ],
        ])
        ->assertStatus(422);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/profile/security/quick-nav', [
            'slots' => [
                ['key' => 'sales', 'icon' => 'not-an-icon'],
            ],
        ])
        ->assertStatus(422);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/profile/security/quick-nav', [
            'slots' => [
                ['key' => 'dashboard', 'icon' => 'dashboard'],
                ['key' => 'sales', 'icon' => 'sales'],
                ['key' => 'inventory', 'icon' => 'inventory'],
                ['key' => 'finance', 'icon' => 'finance'],
                ['key' => 'pos', 'icon' => 'pos'],
            ],
        ])
        ->assertStatus(422);

    $customSlots = [
        ['key' => 'sales-invoices', 'icon' => 'trend'],
        ['key' => 'inventory-opnames', 'icon' => 'check'],
        ['key' => 'approvals', 'icon' => 'sparkles'],
        ['key' => 'pos', 'icon' => 'pos'],
    ];

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/profile/security/quick-nav', [
            'slots' => $customSlots,
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'quick_nav_updated')
        ->assertJsonPath('quick_nav_slots', $customSlots);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.quick_nav_slots', $customSlots);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/profile/security/quick-nav')
        ->assertStatus(200)
        ->assertJsonPath('status', 'quick_nav_reset')
        ->assertJsonPath('quick_nav_slots', null);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.quick_nav_slots', null);

    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->pluck('event_type')
        ->all();

    expect($events)->toContain(
        'PROFILE_QUICK_NAV_UPDATED',
        'PROFILE_QUICK_NAV_RESET',
    );
});

it('supports self-service profile email and phone updates via /api/profile/security/contact', function (): void {
    $firstSignup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Existing Owner',
            'email' => 'taken.owner@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Taken Owner',
        ]);
    $firstSignup->assertStatus(201);

    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Contact Admin',
            'email' => 'contact.admin@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Contact Test',
        ]);
    $signup->assertStatus(201);
    $tenantId = (string) $signup->json('tenant.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    // Reject clearing an existing email address
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/contact', [
            'email' => '',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'EMAIL_REQUIRED');

    // Reject email already registered globally
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/contact', [
            'email' => 'taken.owner@japratest.co.id',
        ])
        ->assertStatus(409)
        ->assertJsonPath('rule_code', 'EMAIL_ALREADY_REGISTERED_GLOBALLY');

    // Update email and phone number
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/contact', [
            'email' => '  Contact.Updated@japratest.co.id  ',
            'phone_number' => '  081234567890  ',
        ])
        ->assertStatus(200)
        ->assertJsonPath('status', 'profile_contact_updated')
        ->assertJsonPath('email', 'contact.updated@japratest.co.id')
        ->assertJsonPath('phone_number', '081234567890');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.email', 'contact.updated@japratest.co.id')
        ->assertJsonPath('user.phone_number', '081234567890');

    // Allow clearing optional phone_number back to null while keeping email intact
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/profile/security/contact', [
            'phone_number' => '   ',
        ])
        ->assertStatus(200)
        ->assertJsonPath('email', 'contact.updated@japratest.co.id')
        ->assertJsonPath('phone_number', null);

    $events = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->pluck('event_type')
        ->all();

    expect($events)->toContain('PROFILE_CONTACT_UPDATED');
});
