<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
});

function createPlatformOperatorWithBearer(string $role, string $email): array
{
    $userId = RlsAndSodTestHarness::uuid7();
    $plainToken = Str::random(48);

    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $userId,
        'full_name' => "Operator {$role}",
        'email' => $email,
        'password_hash' => Hash::make('SuperAdmin#2026!'),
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

it('manages tenants, demo leads, 4-document recovery queue, plans, invoices, and module entitlements with RLS', function (): void {
    [$adminId, $headers] = createPlatformOperatorWithBearer('SUPER_ADMIN', 'root.console@japra.com');

    $tenantId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => 'PT Nusantara Makmur',
        'display_name' => 'Nusantara',
        'slug' => 'nusantara-makmur',
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    $leadId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('demo_requests')->insert([
        'id' => $leadId,
        'full_name' => 'Budi Santoso',
        'work_email' => 'budi@contoh.co.id',
        'company_name' => 'CV Contoh Jaya',
        'status' => 'NEW',
    ]);

    // 1. Tenant Directory & Lifecycle Transition
    $this->withHeaders($headers)
        ->getJson('https://admin.japra.com/api/platform/tenants?search=nusantara')
        ->assertOk()
        ->assertJsonPath('tenants.0.slug', 'nusantara-makmur');

    $this->withHeaders($headers)
        ->patchJson("https://admin.japra.com/api/platform/tenants/{$tenantId}", [
            'status' => 'SUSPENDED_READ_ONLY',
            'contract_quota_overrides' => ['max_branches' => 50],
        ])
        ->assertOk()
        ->assertJsonPath('tenant.status', 'SUSPENDED_READ_ONLY')
        ->assertJsonPath('tenant.contract_quota_overrides.max_branches', 50);

    // 2. Demo Leads
    $this->withHeaders($headers)
        ->patchJson("https://admin.japra.com/api/platform/demo-leads/{$leadId}", [
            'status' => 'SCHEDULED_DEMO',
            'follow_up_notes' => 'Scheduled for Friday 10:00 WIB.',
        ])
        ->assertOk()
        ->assertJsonPath('demo_lead.status', 'SCHEDULED_DEMO');

    // 3. Recovery Queue: must reject APPROVE if fewer than 4 legal docs are verified
    $recRes = $this->withHeaders($headers)
        ->postJson('https://admin.japra.com/api/platform/recovery-requests', [
            'tenant_id' => $tenantId,
            'request_type' => 'COLD_STORAGE_ARCHIVE_DOWNLOAD',
            'requester_name' => 'Direktur Utama',
            'requester_email' => 'dir@nusantara.co.id',
        ])
        ->assertCreated();
    $recoveryId = (string) $recRes->json('recovery_request.id');

    $this->withHeaders($headers)
        ->postJson("https://admin.japra.com/api/platform/recovery-requests/{$recoveryId}/decide", [
            'decision' => 'APPROVE',
            'ktp_verified' => true,
            'nib_verified' => true,
            'siup_verified' => false,
            'akta_verified' => true,
            'verification_notes' => 'Missing SIUP document.',
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'FOUR_LEGAL_DOCUMENTS_REQUIRED');

    $this->withHeaders($headers)
        ->postJson("https://admin.japra.com/api/platform/recovery-requests/{$recoveryId}/decide", [
            'decision' => 'APPROVE',
            'ktp_verified' => true,
            'nib_verified' => true,
            'siup_verified' => true,
            'akta_verified' => true,
            'verification_notes' => 'All 4 legal documents verified.',
        ])
        ->assertOk()
        ->assertJsonPath('recovery_request.status', 'APPROVED');

    // 4. Plans, Invoices (auto 11% PPN), Module Catalog & Tenant Entitlements
    $planRes = $this->withHeaders($headers)
        ->postJson('https://admin.japra.com/api/platform/plans', [
            'code' => 'ENTERPRISE_S6',
            'name' => 'Enterprise Sprint 6',
            'monthly_price_per_branch' => 450000,
            'max_branches' => 100,
        ])
        ->assertCreated();
    expect($planRes->json('plan.code'))->toBe('ENTERPRISE_S6');

    $invRes = $this->withHeaders($headers)
        ->postJson('https://admin.japra.com/api/platform/subscriptions/invoices', [
            'tenant_id' => $tenantId,
            'plan_code' => 'ENTERPRISE_S6',
            'billing_period_start' => '2026-12-01',
            'billing_period_end' => '2026-12-31',
            'subtotal_amount' => 1000000,
            'due_date' => '2026-12-15',
        ])
        ->assertCreated()
        ->assertJsonPath('invoice.tax_ppn_amount', 110000)
        ->assertJsonPath('invoice.total_amount', 1110000);

    $invoiceId = (string) $invRes->json('invoice.id');
    $this->withHeaders($headers)
        ->patchJson("https://admin.japra.com/api/platform/subscriptions/invoices/{$invoiceId}", [
            'status' => 'PAID',
            'efaktur_serial' => '010.001-26.00000001',
        ])
        ->assertOk()
        ->assertJsonPath('invoice.status', 'PAID');

    $this->withHeaders($headers)
        ->postJson('https://admin.japra.com/api/platform/modules', [
            'code' => 'SALES_CHANNELS',
            'name' => 'Omnichannel Sales Channels',
            'category' => 'CORE_ADDON',
            'monthly_price' => 250000,
        ])
        ->assertCreated();

    $this->withHeaders($headers)
        ->postJson("https://admin.japra.com/api/platform/tenants/{$tenantId}/modules", [
            'module_code' => 'SALES_CHANNELS',
            'is_enabled' => true,
            'source' => 'ADDON_SUBSCRIPTION',
        ])
        ->assertOk()
        ->assertJsonPath('entitlement.module_code', 'SALES_CHANNELS');

    // Verify FORCE RLS on tenant_module_entitlements
    $zeroWithoutTenant = RlsAndSodTestHarness::runAsRole('pgsql_write', null, fn ($c) => $c->table('tenant_module_entitlements')->count());
    $oneWithTenant = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('tenant_module_entitlements')->count());
    expect($zeroWithoutTenant)->toBe(0)->and($oneWithTenant)->toBe(1);
});

it('enforces support session approval before 60-minute read-only handoff, CMS Option B isolation, and RBAC', function (): void {
    [$supportId, $supportHeaders] = createPlatformOperatorWithBearer('PLATFORM_SUPPORT', 'support@japra.com');
    [$editorId, $editorHeaders] = createPlatformOperatorWithBearer('CONTENT_EDITOR', 'editor@japra.com');
    [$rootId, $rootHeaders] = createPlatformOperatorWithBearer('SUPER_ADMIN', 'root.rbac@japra.com');

    $tenantId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => 'PT Support Target',
        'display_name' => 'Support Target',
        'slug' => 'support-target',
        'entity_type' => 'PT',
        'sod_profile' => 'LIGHT',
    ]);

    // 1. Support session requires Tenant Admin approval before handoff
    $sessRes = $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/support/sessions', [
            'tenant_id' => $tenantId,
            'reason' => 'Investigate POS sync latency reported in ticket #441.',
        ])
        ->assertCreated()
        ->assertJsonPath('support_session.status', 'PENDING_APPROVAL');
    $sessionId = (string) $sessRes->json('support_session.id');

    $this->withHeaders($supportHeaders)
        ->postJson("https://admin.japra.com/api/platform/support/sessions/{$sessionId}/handoff")
        ->assertConflict()
        ->assertJsonPath('error', 'TENANT_ADMIN_APPROVAL_REQUIRED');

    // Simulate Tenant Admin approval under RLS
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($c) use ($sessionId): void {
        $c->table('platform_support_sessions')->where('id', $sessionId)->update([
            'status' => 'APPROVED',
            'approved_at' => now(),
        ]);
    });

    $this->withHeaders($supportHeaders)
        ->postJson("https://admin.japra.com/api/platform/support/sessions/{$sessionId}/handoff")
        ->assertOk()
        ->assertJsonPath('handoff.read_only_mode', 'SET LOCAL TRANSACTION READ ONLY');

    // 2. CONTENT_EDITOR can edit/publish Public Site CMS Option B but is blocked 403 on tenant/system routes
    $this->withHeaders($editorHeaders)
        ->getJson('https://admin.japra.com/api/platform/tenants')
        ->assertForbidden()
        ->assertJsonPath('error', 'PLATFORM_ROLE_FORBIDDEN');

    $this->withHeaders($editorHeaders)
        ->putJson('https://admin.japra.com/api/platform/public-site/hero_metrics/draft', [
            'locale' => 'id',
            'draft_payload' => ['headline' => 'ERP & POS Multi-Cabang Indonesia'],
        ])
        ->assertOk()
        ->assertJsonPath('section.section_key', 'hero_metrics');

    $this->withHeaders($editorHeaders)
        ->postJson('https://admin.japra.com/api/platform/public-site/hero_metrics/publish')
        ->assertOk()
        ->assertJsonPath('section.status', 'PUBLISHED')
        ->assertJsonPath('section.revalidate_tag', 'public-site');

    // 3. System Health, Holidays & Platform Admins (SUPER_ADMIN only)
    $this->withHeaders($rootHeaders)
        ->getJson('https://admin.japra.com/api/platform/system/health')
        ->assertOk()
        ->assertJsonPath('overall_status', 'HEALTHY');

    $this->withHeaders($supportHeaders)
        ->getJson('https://admin.japra.com/api/platform/system/admins')
        ->assertForbidden();

    $this->withHeaders($rootHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/holidays', [
            'holiday_date' => '2026-08-17',
            'name' => 'Hari Kemerdekaan RI',
        ])
        ->assertCreated();

    $this->withHeaders($rootHeaders)
        ->getJson('https://admin.japra.com/api/platform/system/audit-logs')
        ->assertOk();
});
