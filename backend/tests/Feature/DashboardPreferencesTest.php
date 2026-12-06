<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function bootstrapDashboardPrefsTenant(mixed $test, string $email, string $company): array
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
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $company).'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'CV',
            'sod_profile' => 'STRICT',
            'legal_name' => $company,
            'display_name' => $company,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Unit Utama',
            'unit_type' => 'RETAIL',
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Pusat',
            'code' => 'HQ-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT'],
        ])
        ->assertStatus(200);

    return ['tenant_id' => $tenantId];
}

it('returns default preferences, saves customized layout & quick access, sanitizes tampered payloads, and resets cleanly', function (): void {
    bootstrapDashboardPrefsTenant($this, 'ta-prefs@japra.test', 'PT Prefs Demo');

    // 1. Default GET returns uncustomized EXECUTIVE_TA layout
    $initial = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/preferences');
    $initial->assertStatus(200);
    $initial->assertJsonPath('view_mode', 'EXECUTIVE_TA');
    $initial->assertJsonPath('is_customized', false);
    $initial->assertJsonPath('quick_access.enabled', true);
    $initial->assertJsonPath('quick_access.items', null);
    expect($initial->json('widgets_layout'))->toHaveCount(15);

    // 2. PUT saves custom order, hidden widgets, resized col_span, and Quick Access settings
    // Also includes tampered unknown widget + malicious external URL to assert sanitization
    $saved = $this->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/dashboard/preferences', [
            'widgets_layout' => [
                ['id' => 'monthly_sales_target', 'visible' => true, 'col_span' => 12, 'row_span' => 2],
                ['id' => 'kpi_radar', 'visible' => false, 'col_span' => 4, 'row_span' => 1],
                ['id' => 'injected_widget', 'visible' => true, 'col_span' => 6, 'row_span' => 3],
            ],
            'quick_access' => [
                'enabled' => false,
                'items' => ['/inventory', '/pos?tab=orders', 'https://evil.example', '/../secret'],
            ],
        ]);
    $saved->assertStatus(200);
    $saved->assertJsonPath('is_customized', true);
    $saved->assertJsonPath('widgets_layout.0.id', 'monthly_sales_target');
    $saved->assertJsonPath('widgets_layout.0.col_span', 12);
    $saved->assertJsonPath('widgets_layout.0.row_span', 2);
    $saved->assertJsonPath('widgets_layout.1.id', 'kpi_radar');
    $saved->assertJsonPath('widgets_layout.1.visible', false);
    $saved->assertJsonPath('quick_access.enabled', false);
    $saved->assertJsonPath('quick_access.items', ['/inventory', '/pos?tab=orders']);

    $ids = array_column($saved->json('widgets_layout'), 'id');
    expect($ids)->not->toContain('injected_widget');
    expect($ids)->toHaveCount(15);

    // 3. Subsequent GET immediately reflects saved changes (Primary Read)
    $afterSave = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/dashboard/preferences');
    $afterSave->assertStatus(200);
    $afterSave->assertJsonPath('is_customized', true);
    $afterSave->assertJsonPath('widgets_layout.0.id', 'monthly_sales_target');
    $afterSave->assertJsonPath('quick_access.enabled', false);

    // 4. DELETE resets back to defaults
    $reset = $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/dashboard/preferences');
    $reset->assertStatus(200);
    $reset->assertJsonPath('is_customized', false);
    $reset->assertJsonPath('widgets_layout.0.id', 'kpi_radar');
    $reset->assertJsonPath('quick_access.enabled', true);
    $reset->assertJsonPath('quick_access.items', null);
});
