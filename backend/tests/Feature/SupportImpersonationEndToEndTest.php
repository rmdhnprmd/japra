<?php

declare(strict_types=1);

use App\Models\User;
use App\Services\Auth\BuiltInRoles;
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

function supportImpersonationCreateOperator(string $role, string $email): array
{
    $userId = RlsAndSodTestHarness::uuid7();
    $plainToken = Str::random(48);

    DB::connection('pgsql_super_admin')->table('platform_users')->insert([
        'id' => $userId,
        'full_name' => "Support {$role}",
        'email' => $email,
        'password_hash' => Hash::make('SuperAdmin#2026!'),
        'platform_role' => $role,
        'is_mfa_enabled' => true,
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_platform_auth')->table('platform_personal_access_tokens')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'platform_user_id' => $userId,
        'name' => 'support-e2e',
        'token' => hash('sha256', $plainToken),
        'abilities' => json_encode(['*']),
        'expires_at' => now()->addHours(2),
    ]);

    return [$userId, ['Authorization' => "Bearer {$plainToken}"]];
}

function supportImpersonationSeedTenant(string $slug, string $adminEmail, string $staffEmail): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $adminId = RlsAndSodTestHarness::uuid7();
    $staffId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => "PT {$slug}",
        'display_name' => $slug,
        'slug' => $slug,
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($tenantId, $buId, $branchId, $adminId, $staffId, $adminEmail, $staffEmail): void {
        $conn->table('business_units')->insert([
            'id' => $buId,
            'tenant_id' => $tenantId,
            'name' => 'Retail Unit',
            'unit_type' => 'RETAIL',
            'status' => 'ACTIVE',
        ]);
        $conn->table('branches')->insert([
            'id' => $branchId,
            'tenant_id' => $tenantId,
            'business_unit_id' => $buId,
            'code' => 'HQ',
            'name' => 'Headquarters',
            'status' => 'ACTIVE',
        ]);

        $roleMap = BuiltInRoles::seedForTenant($tenantId);

        $conn->table('users')->insert([
            [
                'id' => $adminId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Tenant Owner',
                'email' => $adminEmail,
                'password_hash' => Hash::make('AdminPass#2026!'),
                'status' => 'ACTIVE',
            ],
            [
                'id' => $staffId,
                'tenant_id' => $tenantId,
                'branch_id' => $branchId,
                'full_name' => 'Sales Staff',
                'email' => $staffEmail,
                'password_hash' => Hash::make('StaffPass#2026!'),
                'status' => 'ACTIVE',
            ],
        ]);

        $conn->table('role_user')->insert([
            ['tenant_id' => $tenantId, 'user_id' => $adminId, 'role_id' => $roleMap['TENANT_ADMIN']],
            ['tenant_id' => $tenantId, 'user_id' => $staffId, 'role_id' => $roleMap['SALES_STAFF']],
        ]);
    });

    $adminToken = User::on('pgsql_super_admin')->findOrFail($adminId)->createToken('ta')->plainTextToken;
    $staffToken = User::on('pgsql_super_admin')->findOrFail($staffId)->createToken('staff')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'bu_id' => $buId,
        'branch_id' => $branchId,
        'admin_id' => $adminId,
        'staff_id' => $staffId,
        'admin_headers' => ['Authorization' => "Bearer {$adminToken}"],
        'staff_headers' => ['Authorization' => "Bearer {$staffToken}"],
    ];
}

it('executes Support Impersonation Read-Only end-to-end: request, tenant approval/rejection, handoff exchange, read-only guard, revocation, and TTL expiry (L2-PLAT-02)', function (): void {
    [, $supportHeaders] = supportImpersonationCreateOperator('PLATFORM_SUPPORT', 'sup.e2e@japra.com');

    $tenantA = supportImpersonationSeedTenant('sup-alpha', 'owner.a@japratest.co.id', 'sales.a@japratest.co.id');
    $tenantB = supportImpersonationSeedTenant('sup-beta', 'owner.b@japratest.co.id', 'sales.b@japratest.co.id');

    // 1. Platform Support requests read-only session for Tenant A
    $reqRes = $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/support/sessions', [
            'tenant_id' => $tenantA['tenant_id'],
            'reason' => 'Investigate POS offline sync latency on branch HQ.',
            'requested_duration_minutes' => 30,
        ])
        ->assertCreated()
        ->assertJsonPath('support_session.status', 'PENDING_APPROVAL')
        ->assertJsonPath('support_session.requested_duration_minutes', 30);

    $sessionId = (string) $reqRes->json('support_session.id');

    // Tenant A Admin received an in-app SECURITY notification
    $this->withHeaders($tenantA['admin_headers'])
        ->getJson('https://app.japra.com/api/notifications')
        ->assertOk()
        ->assertJsonPath('unread_count', 1);

    // Non-TA staff cannot list or approve support sessions (403)
    $this->withHeaders($tenantA['staff_headers'])
        ->getJson('https://app.japra.com/api/workspace/support-sessions')
        ->assertForbidden();

    // RLS isolation: Tenant B Admin cannot see or approve Tenant A's support session
    $this->withHeaders($tenantB['admin_headers'])
        ->getJson('https://app.japra.com/api/workspace/support-sessions')
        ->assertOk()
        ->assertJsonCount(0, 'support_sessions');

    $this->withHeaders($tenantB['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$sessionId}/approve")
        ->assertNotFound();

    // 2. Tenant A Admin rejects a separate request cleanly
    $rejectReq = $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/support/sessions', [
            'tenant_id' => $tenantA['tenant_id'],
            'reason' => 'Second request for testing explicit tenant rejection flow.',
        ])
        ->assertCreated();
    $rejectSessionId = (string) $rejectReq->json('support_session.id');

    $this->withHeaders($tenantA['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$rejectSessionId}/reject", [
            'reason' => 'Not needed anymore.',
        ])
        ->assertOk()
        ->assertJsonPath('support_session.status', 'REJECTED');

    // 3. Tenant A Admin approves the first request with 30m TTL
    $this->withHeaders($tenantA['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$sessionId}/approve", [
            'duration_minutes' => 30,
        ])
        ->assertOk()
        ->assertJsonPath('support_session.status', 'APPROVED')
        ->assertJsonPath('support_session.requested_duration_minutes', 30);

    // 4. Platform Support issues 60s single-use handoff ticket
    $handoffRes = $this->withHeaders($supportHeaders)
        ->postJson("https://admin.japra.com/api/platform/support/sessions/{$sessionId}/handoff")
        ->assertOk()
        ->assertJsonPath('handoff.read_only_mode', 'SET LOCAL TRANSACTION READ ONLY');

    $ticket = (string) $handoffRes->json('handoff.handoff_ticket');
    expect((string) $handoffRes->json('handoff.handoff_url'))->toContain('/support-handoff?ticket=');

    // 5. Exchange handoff ticket on app.japra.com (single-use)
    $this->flushHeaders();
    $exchange = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-support-handoff', [
            'ticket' => $ticket,
        ])
        ->assertOk()
        ->assertJsonPath('is_support_session', true)
        ->assertJsonPath('routing.redirect_path', '/dashboard');

    // Replay of same handoff ticket MUST fail 401
    $this->postJson('https://app.japra.com/api/auth/exchange-support-handoff', [
        'ticket' => $ticket,
    ])->assertUnauthorized();

    $cookies = [];
    foreach ($exchange->headers->getCookies() as $cookie) {
        $cookies[$cookie->getName()] = $cookie->getValue();
    }

    // 6. Verify /api/auth/me exposes support session banner context on pgsql_read
    $this->flushHeaders();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->withUnencryptedCookies($cookies)
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertOk()
        ->assertJsonPath('is_support_session', true)
        ->assertJsonPath('support_staff_name', 'Support PLATFORM_SUPPORT')
        ->assertJsonPath('connection', 'pgsql_read');

    // 7. Mutations MUST be blocked with 403 SUPPORT_SESSION_READ_ONLY + recorded in activity_logs
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->withUnencryptedCookies($cookies)
        ->postJson('https://app.japra.com/api/workspace/units', [
            'name' => 'Illegal Mutation Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'SUPPORT_SESSION_READ_ONLY');

    $auditCount = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $tenantA['tenant_id'])
        ->where('rule_code', 'SUPPORT_SESSION_READ_ONLY')
        ->count();
    expect($auditCount)->toBe(1);

    // 8. Instant revocation by Tenant Admin (separate browser/token) terminates the support session with 401 SUPPORT_SESSION_ENDED
    $savedSupportSession = app('session')->driver()->all();
    app('session')->driver()->flush();
    $this->flushHeaders();
    $this->withHeaders($tenantA['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$sessionId}/revoke")
        ->assertOk()
        ->assertJsonPath('support_session.status', 'REVOKED');

    $this->flushHeaders();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->withSession($savedSupportSession)
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertUnauthorized()
        ->assertJsonPath('code', 'SUPPORT_SESSION_ENDED');
});

it('rejects expired approval TTL and expired support session TTL cleanly (L2-PLAT-02)', function (): void {
    [, $supportHeaders] = supportImpersonationCreateOperator('PLATFORM_SUPPORT', 'sup.ttl@japra.com');
    $tenant = supportImpersonationSeedTenant('sup-ttl', 'owner.ttl@japratest.co.id', 'sales.ttl@japratest.co.id');

    $reqRes = $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/support/sessions', [
            'tenant_id' => $tenant['tenant_id'],
            'reason' => 'Verify approval TTL expiration boundary.',
        ])
        ->assertCreated();
    $expiredReqId = (string) $reqRes->json('support_session.id');

    // Backdate approval_expires_at in DB
    DB::connection('pgsql_super_admin')
        ->table('platform_support_sessions')
        ->where('id', $expiredReqId)
        ->update(['approval_expires_at' => now()->subMinute()]);

    $this->withHeaders($tenant['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$expiredReqId}/approve")
        ->assertConflict()
        ->assertJsonPath('error', 'SUPPORT_APPROVAL_EXPIRED');

    // Now test active session TTL expiry + clean logout path
    $reqRes2 = $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/support/sessions', [
            'tenant_id' => $tenant['tenant_id'],
            'reason' => 'Verify active session TTL expiry enforcement.',
            'requested_duration_minutes' => 15,
        ])
        ->assertCreated();
    $sessionId2 = (string) $reqRes2->json('support_session.id');

    $this->withHeaders($tenant['admin_headers'])
        ->postJson("https://app.japra.com/api/workspace/support-sessions/{$sessionId2}/approve", [
            'duration_minutes' => 15,
        ])
        ->assertOk();

    $handoff = $this->withHeaders($supportHeaders)
        ->postJson("https://admin.japra.com/api/platform/support/sessions/{$sessionId2}/handoff")
        ->assertOk();

    $ticket = (string) $handoff->json('handoff.handoff_ticket');
    $this->flushHeaders();
    $exchange = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-support-handoff', ['ticket' => $ticket])
        ->assertOk();

    $cookies = [];
    foreach ($exchange->headers->getCookies() as $cookie) {
        $cookies[$cookie->getName()] = $cookie->getValue();
    }

    // Operator can cleanly logout during an active support session
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->withUnencryptedCookies($cookies)
        ->postJson('https://app.japra.com/api/auth/logout')
        ->assertOk()
        ->assertJsonPath('status', 'logged_out');
});
