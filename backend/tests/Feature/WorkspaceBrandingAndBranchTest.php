<?php

declare(strict_types=1);

use App\Models\User;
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

function makePngDataUrlForTest(int $width, int $height, int $red, int $green, int $blue): string
{
    $img = imagecreatetruecolor($width, $height);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    $color = imagecolorallocatealpha($img, $red, $green, $blue, 0);
    imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $color);

    ob_start();
    imagepng($img);
    $binary = (string) ob_get_clean();
    imagedestroy($img);

    return 'data:image/png;base64,'.base64_encode($binary);
}

/**
 * @return array{tenant_id: string, user_id: string, unit_id: string, branch_id: string}
 */
function bootstrapBrandingTenant(mixed $test, string $email, string $company, string $tier = 'TRIAL'): array
{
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
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => $company,
            'display_name' => $company,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Retail Division',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Utama',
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

function loginAsBranchManager(
    mixed $test,
    string $tenantId,
    string $branchId,
    string $fullName,
    string $email,
    string $staffId,
    string $username,
): void {
    $bmRoleId = DB::connection('pgsql_super_admin')->table('roles')
        ->where('tenant_id', $tenantId)
        ->where('code', 'BRANCH_MANAGER')
        ->value('id');

    $staffUser = User::on('pgsql_super_admin')->create([
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => $fullName,
        'email' => $email,
        'staff_id' => $staffId,
        'username' => $username,
        'password_hash' => Hash::make('Password123!'),
    ]);

    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'user_id' => $staffUser->id,
        'role_id' => $bmRoleId,
        'tenant_id' => $tenantId,
    ]);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout')
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'Password123!',
        ])
        ->assertStatus(200);
}

it('updates tenant workspace profile & logo, blocks non-TA staff, and omits base64 from activity_logs', function (): void {
    ['tenant_id' => $tenantId, 'unit_id' => $unitId, 'branch_id' => $branchId] = bootstrapBrandingTenant(
        $this,
        'owner@brand-corp.co.id',
        'PT Brand Nusantara',
        'BUSINESS',
    );

    $tenantLogo = makePngDataUrlForTest(400, 120, 30, 80, 180);

    // Invalid logo returns 422 INVALID_LOGO_IMAGE
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile', [
            'logo_data_url' => 'not-a-valid-image',
        ])
        ->assertStatus(422)
        ->assertJsonPath('code', 'INVALID_LOGO_IMAGE');

    // Valid Tenant Admin profile update
    $profileRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile', [
            'display_name' => 'Brand Nusantara Group',
            'logo_data_url' => $tenantLogo,
        ]);

    $profileRes->assertStatus(200)
        ->assertJsonPath('tenant.legal_name', 'PT Brand Nusantara')
        ->assertJsonPath('tenant.display_name', 'Brand Nusantara Group');

    $savedTenantLogo = (string) $profileRes->json('tenant.logo_data_url');
    expect($savedTenantLogo)->toStartWith('data:image/png;base64,')
        ->and($profileRes->json('tenant.logo_updated_at'))->not->toBeNull();

    // /api/auth/me reflects updated tenant display_name and logo
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('tenant.display_name', 'Brand Nusantara Group')
        ->assertJsonPath('tenant.logo_data_url', $savedTenantLogo);

    // activity_logs must not persist raw base64 data URLs
    $profileLog = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'TENANT_PROFILE_UPDATED')
        ->latest('created_at')
        ->first();

    expect($profileLog)->not->toBeNull();
    $metaJson = (string) $profileLog->audit_metadata;
    expect($metaJson)->not->toContain('data:image/')
        ->and(json_decode($metaJson, true))->toMatchArray([
            'display_name' => 'Brand Nusantara Group',
            'logo_updated' => true,
            'has_logo' => true,
        ]);

    // Non-TA staff receives 403 on workspace profile & unit endpoints
    $bmRoleId = DB::connection('pgsql_super_admin')->table('roles')
        ->where('tenant_id', $tenantId)
        ->where('code', 'BRANCH_MANAGER')
        ->value('id');

    $bmUser = User::on('pgsql_super_admin')->create([
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Branch Manager NonTA',
        'email' => 'bm@brand-corp.co.id',
        'staff_id' => 'BM-BRAND-01',
        'username' => 'bm-brand-01',
        'password_hash' => Hash::make('Password123!'),
    ]);

    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'user_id' => $bmUser->id,
        'role_id' => $bmRoleId,
        'tenant_id' => $tenantId,
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout')
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'bm@brand-corp.co.id',
            'password' => 'Password123!',
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile', [
            'display_name' => 'Unauthorized Rename',
        ])
        ->assertStatus(403);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/units/{$unitId}", [
            'brand_name' => 'Unauthorized Brand',
        ])
        ->assertStatus(403);
});

it('updates business unit branding, branch address & phone, and enriches /api/auth/me & /api/pos/bootstrap with brand fallback', function (): void {
    ['tenant_id' => $tenantId, 'unit_id' => $unitId, 'branch_id' => $branchId] = bootstrapBrandingTenant(
        $this,
        'owner@kopi-unit.co.id',
        'PT Kopi Holding',
        'TRIAL',
    );

    $tenantLogo = makePngDataUrlForTest(360, 100, 120, 60, 20);
    $unitLogo = makePngDataUrlForTest(240, 240, 20, 140, 90);

    $profileRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile', [
            'display_name' => 'Kopi Holding Group',
            'logo_data_url' => $tenantLogo,
        ]);
    $profileRes->assertStatus(200);
    $savedTenantLogo = (string) $profileRes->json('tenant.logo_data_url');

    // Update branch address & phone_number
    $branchRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/branches/{$branchId}", [
            'name' => 'Cabang Kemang',
            'address' => 'Jl. Kemang Raya No. 42, Jakarta Selatan',
            'phone_number' => '+62 21 555 8899',
        ]);
    $branchRes->assertStatus(200)
        ->assertJsonPath('branch.name', 'Cabang Kemang')
        ->assertJsonPath('branch.address', 'Jl. Kemang Raya No. 42, Jakarta Selatan')
        ->assertJsonPath('branch.phone_number', '+62 21 555 8899');

    // Verify BRANCH_UPDATED audit metadata flags
    $branchLog = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'BRANCH_UPDATED')
        ->latest('created_at')
        ->first();
    expect(json_decode((string) $branchLog->audit_metadata, true))->toMatchArray([
        'name' => 'Cabang Kemang',
        'has_address' => true,
        'has_phone' => true,
    ]);

    // Provision Trial SANDBOX-POS-01 device and test POS bootstrap fallback to Tenant logo & display_name
    $sandboxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/sandbox');
    $sandboxRes->assertStatus(200);
    $sandboxDeviceId = (string) $sandboxRes->json('data.device.id');

    $bootFallback = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$sandboxDeviceId}");
    $bootFallback->assertStatus(200)
        ->assertJsonPath('data.tenant.legal_name', 'PT Kopi Holding')
        ->assertJsonPath('data.tenant.logo_data_url', $savedTenantLogo)
        ->assertJsonPath('data.branch.name', 'Cabang Kemang')
        ->assertJsonPath('data.branch.address', 'Jl. Kemang Raya No. 42, Jakarta Selatan')
        ->assertJsonPath('data.branch.phone_number', '+62 21 555 8899')
        ->assertJsonPath('data.branch.brand_name', 'Kopi Holding Group')
        ->assertJsonPath('data.branch.logo_data_url', $savedTenantLogo);

    // Update Business Unit brand_name & unit logo -> overrides Tenant branding
    $unitRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/units/{$unitId}", [
            'brand_name' => 'Kopi Kenangan Senja',
            'logo_data_url' => $unitLogo,
        ]);
    $unitRes->assertStatus(200)
        ->assertJsonPath('business_unit.brand_name', 'Kopi Kenangan Senja');

    $savedUnitLogo = (string) $unitRes->json('business_unit.logo_data_url');
    expect($savedUnitLogo)->toStartWith('data:image/png;base64,')
        ->and($savedUnitLogo)->not->toBe($savedTenantLogo);

    // GET /api/workspace/units and /api/auth/me include unit branding & branch contact fields
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/units')
        ->assertStatus(200)
        ->assertJsonPath('business_units.0.brand_name', 'Kopi Kenangan Senja')
        ->assertJsonPath('business_units.0.logo_data_url', $savedUnitLogo);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('organization.business_units.0.brand_name', 'Kopi Kenangan Senja')
        ->assertJsonPath('organization.business_units.0.logo_data_url', $savedUnitLogo)
        ->assertJsonPath('organization.business_units.0.branches.0.address', 'Jl. Kemang Raya No. 42, Jakarta Selatan')
        ->assertJsonPath('organization.business_units.0.branches.0.phone_number', '+62 21 555 8899');

    // POS bootstrap now uses unit brand_name & unit logo while tenant.logo_data_url remains parent logo
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$sandboxDeviceId}")
        ->assertStatus(200)
        ->assertJsonPath('data.tenant.logo_data_url', $savedTenantLogo)
        ->assertJsonPath('data.branch.brand_name', 'Kopi Kenangan Senja')
        ->assertJsonPath('data.branch.logo_data_url', $savedUnitLogo);

    // Clearing unit logo with null falls back to tenant logo again
    $clearUnit = $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson("https://app.japra.com/api/workspace/units/{$unitId}", [
            'logo_data_url' => null,
        ]);
    $clearUnit->assertStatus(200)
        ->assertJsonPath('business_unit.logo_data_url', null)
        ->assertJsonPath('business_unit.logo_updated_at', null);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$sandboxDeviceId}")
        ->assertStatus(200)
        ->assertJsonPath('data.branch.brand_name', 'Kopi Kenangan Senja')
        ->assertJsonPath('data.branch.logo_data_url', $savedTenantLogo);

    // Verify BUSINESS_UNIT_UPDATED log never stores raw base64
    $unitLog = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'BUSINESS_UNIT_UPDATED')
        ->latest('created_at')
        ->first();
    expect((string) $unitLog->audit_metadata)->not->toContain('data:image/');

    // Branch-assigned staff receives user.branch.address & user.branch.phone_number on /api/auth/me
    loginAsBranchManager(
        $this,
        $tenantId,
        $branchId,
        'Kemang Manager',
        'kemang@kopi-unit.co.id',
        'BM-KMG-01',
        'bm-kmg-01',
    );
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('user.branch.address', 'Jl. Kemang Raya No. 42, Jakarta Selatan')
        ->assertJsonPath('user.branch.phone_number', '+62 21 555 8899');
});

it('requires Tenant Admin Online PIN to update legal_name, records audit log, and blocks non-TA staff', function (): void {
    ['tenant_id' => $tenantId, 'branch_id' => $branchId] = bootstrapBrandingTenant(
        $this,
        'owner@legal-fix.co.id',
        'PT Typo Nusanatra',
        'BUSINESS',
    );

    // Wrong Online PIN is rejected with 403 INVALID_ONLINE_PIN
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile/legal-name', [
            'legal_name' => 'PT Kopi Nusantara',
            'online_pin' => '111111',
            'reason' => 'Fix onboarding typo',
        ])
        ->assertStatus(403)
        ->assertJsonPath('code', 'INVALID_ONLINE_PIN');

    // Legal name remains unchanged after failed PIN
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('tenant.legal_name', 'PT Typo Nusanatra');

    // Valid Online PIN updates legal_name and logs old -> new in activity_logs
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile/legal-name', [
            'legal_name' => 'PT Kopi Nusantara',
            'online_pin' => '739154',
            'reason' => 'Fix onboarding typo',
        ])
        ->assertStatus(200)
        ->assertJsonPath('tenant.legal_name', 'PT Kopi Nusantara');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(200)
        ->assertJsonPath('tenant.legal_name', 'PT Kopi Nusantara');

    $legalLog = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'TENANT_LEGAL_NAME_UPDATED')
        ->latest('created_at')
        ->first();

    expect($legalLog)->not->toBeNull()
        ->and(json_decode((string) $legalLog->audit_metadata, true))->toMatchArray([
            'old_legal_name' => 'PT Typo Nusanatra',
            'new_legal_name' => 'PT Kopi Nusantara',
            'reason' => 'Fix onboarding typo',
        ]);

    // Non-Tenant Admin staff receives 403
    loginAsBranchManager(
        $this,
        $tenantId,
        $branchId,
        'BM Legal Check',
        'bm@legal-fix.co.id',
        'BM-LEG-01',
        'bm-leg-01',
    );

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->patchJson('https://app.japra.com/api/workspace/profile/legal-name', [
            'legal_name' => 'PT Unauthorized',
            'online_pin' => '739154',
        ])
        ->assertStatus(403);
});
