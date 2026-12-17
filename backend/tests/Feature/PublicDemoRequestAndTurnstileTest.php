<?php

declare(strict_types=1);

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
    $this->flushHeaders();
});

it('validates Turnstile, rate limits, persists demo leads to demo_requests, and surfaces them in Platform Console (L2-PUB-01)', function (): void {
    // 1. Invalid Turnstile token is rejected with 422
    $this->postJson('https://app.japra.com/api/public/demo-requests', [
        'full_name' => 'Rina Wijaya',
        'company_name' => 'PT Kopi Nusantara',
        'email' => 'rina@kopinusantara.co.id',
        'whatsapp' => '+6281234567890',
        'branch_count_tier' => '6-20',
        'plan_interest' => 'business',
        'turnstile_token' => 'INVALID_TURNSTILE',
    ])->assertUnprocessable()
        ->assertJsonPath('code', 'TURNSTILE_VERIFICATION_FAILED');

    // 2. Valid submission using landing form field names persists into demo_requests
    $res = $this->withHeaders([
        'CF-Turnstile-Response' => 'valid_test_token',
    ])->postJson('https://app.japra.com/api/public/demo-requests', [
        'full_name' => 'Rina Wijaya',
        'company_name' => 'PT Kopi Nusantara',
        'email' => 'Rina@KopiNusantara.co.id',
        'whatsapp' => '+6281234567890',
        'branch_count_tier' => '6-20',
        'primary_need' => 'Multi-branch POS and accounting',
        'plan_interest' => 'business',
    ])->assertCreated()
        ->assertJsonPath('status', 'received')
        ->assertJsonPath('demo_request.work_email', 'rina@kopinusantara.co.id')
        ->assertJsonPath('demo_request.plan_interest', 'BUSINESS')
        ->assertJsonPath('demo_request.status', 'NEW');

    $leadId = (string) $res->json('demo_request.id');

    // 3. Lead is immediately visible in Platform Console Demo Leads endpoint
    $adminId = RlsAndSodTestHarness::uuid7();
    $plainToken = Str::random(48);
    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $adminId,
        'full_name' => 'Platform Ops',
        'email' => 'ops.demo@japra.com',
        'password_hash' => Hash::make('SuperAdmin#2026!'),
        'platform_role' => 'OPS_BILLING',
        'is_mfa_enabled' => true,
        'status' => 'ACTIVE',
    ]);
    DB::connection('pgsql_platform_auth')->table('platform_personal_access_tokens')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'platform_user_id' => $adminId,
        'name' => 'demo-lead-test',
        'token' => hash('sha256', $plainToken),
        'abilities' => json_encode(['*']),
        'expires_at' => now()->addHour(),
    ]);

    $this->withHeaders(['Authorization' => "Bearer {$plainToken}"])
        ->getJson('https://admin.japra.com/api/platform/demo-leads')
        ->assertOk()
        ->assertJsonPath('demo_leads.0.id', $leadId)
        ->assertJsonPath('demo_leads.0.company_name', 'PT Kopi Nusantara');

    // 4. Rate limiter blocks excessive submissions per IP (429)
    config(['japra.rate_limits.public_demo_per_hour' => 2]);
    Cache::flush();

    for ($i = 0; $i < 2; $i++) {
        $this->withHeaders(['CF-Turnstile-Response' => 'ok_token'])
            ->postJson('https://app.japra.com/api/public/demo-requests', [
                'full_name' => "Lead {$i}",
                'company_name' => "PT Lead {$i}",
                'work_email' => "lead{$i}@example.co.id",
            ])
            ->assertCreated();
    }

    $this->withHeaders(['CF-Turnstile-Response' => 'ok_token'])
        ->postJson('https://app.japra.com/api/public/demo-requests', [
            'full_name' => 'Lead Blocked',
            'company_name' => 'PT Blocked',
            'work_email' => 'blocked@example.co.id',
        ])
        ->assertStatus(429);

    // 5. Verify /api/auth/signup Turnstile & throttle parity (L2-PUB-01 + L2-AUTH-03)
    $this->flushHeaders();
    $this->postJson('https://app.japra.com/api/auth/signup', [
        'full_name' => 'Bot User',
        'email' => 'bot@example.co.id',
        'password' => 'StrongPass#2026!',
        'turnstile_token' => 'INVALID_TURNSTILE',
    ])->assertUnprocessable()
        ->assertJsonPath('code', 'TURNSTILE_VERIFICATION_FAILED');
});
