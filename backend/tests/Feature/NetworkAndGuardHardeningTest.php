<?php

declare(strict_types=1);

use App\Models\Role;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Config\ProductionConfigGuard;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Cookie\CookieValuePrefix;
use Illuminate\Http\Request;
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
    $this->flushHeaders();
});

it('resolves client IP and HTTPS scheme behind TrustProxies and throttles attacker IP without blocking other users behind same proxy (L2-NET-01)', function (): void {
    // 1. Trusted private proxy forwarding real client IP + HTTPS proto
    $trustedProxyServer = [
        'REMOTE_ADDR' => '10.0.1.5',
        'HTTP_X_FORWARDED_FOR' => '198.51.100.77',
        'HTTP_X_FORWARDED_PROTO' => 'https',
        'HTTP_X_FORWARDED_HOST' => 'app.japra.com',
        'HTTP_X_FORWARDED_PORT' => '443',
    ];

    $reqTrusted = Request::create(
        'http://app.japra.com/api/health',
        'GET',
        server: $trustedProxyServer,
    );
    app(Kernel::class)->handle($reqTrusted);

    expect($reqTrusted->ip())->toBe('198.51.100.77')
        ->and($reqTrusted->isSecure())->toBeTrue();

    // 2. Untrusted public REMOTE_ADDR spoofing X-Forwarded-For MUST be ignored
    $untrustedProxyServer = [
        'REMOTE_ADDR' => '203.0.113.9',
        'HTTP_X_FORWARDED_FOR' => '198.51.100.99',
        'HTTP_X_FORWARDED_PROTO' => 'https',
        'HTTP_X_FORWARDED_HOST' => 'app.japra.com',
    ];

    $reqUntrusted = Request::create(
        'http://app.japra.com/api/health',
        'GET',
        server: $untrustedProxyServer,
    );
    app(Kernel::class)->handle($reqUntrusted);

    expect($reqUntrusted->ip())->toBe('203.0.113.9')
        ->and($reqUntrusted->isSecure())->toBeFalse();

    // 3. IP-based rate limiter behind same trusted proxy throttles attacker IP (198.51.100.77) without blocking innocent client (198.51.100.88)
    config(['japra.rate_limits.xendit_webhook_per_minute' => 2]);

    for ($i = 0; $i < 2; $i++) {
        $this->withServerVariables([
            'REMOTE_ADDR' => '10.0.1.5',
            'HTTP_X_FORWARDED_FOR' => '198.51.100.77',
            'HTTP_X_FORWARDED_PROTO' => 'https',
        ])->withHeaders([
            'Host' => 'app.japra.com',
            'X-CALLBACK-TOKEN' => 'invalid-token',
        ])->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => "evt-atk-{$i}"])
            ->assertStatus(401);
    }

    $this->withServerVariables([
        'REMOTE_ADDR' => '10.0.1.5',
        'HTTP_X_FORWARDED_FOR' => '198.51.100.77',
        'HTTP_X_FORWARDED_PROTO' => 'https',
    ])->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'invalid-token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-atk-3'])
        ->assertStatus(429);

    // Innocent user via the exact same reverse proxy IP 10.0.1.5 is NOT throttled
    $this->withServerVariables([
        'REMOTE_ADDR' => '10.0.1.5',
        'HTTP_X_FORWARDED_FOR' => '198.51.100.88',
        'HTTP_X_FORWARDED_PROTO' => 'https',
    ])->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'invalid-token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-clean-1'])
        ->assertStatus(401);
});

it('detects session surface strictly from Host and enforces CSRF X-XSRF-TOKEN on cookie mutations while exempting webhooks and Bearer/DPoP (L2-NET-02)', function (): void {
    // 1. Spoofed X-Japra-Surface / Origin / Referer headers MUST NOT override Host-based session cookie resolution
    $spoofedSurface = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Japra-Surface' => 'pos',
        'Origin' => 'http://localhost:3001',
        'Referer' => 'https://pos.japra.com/register',
    ])->getJson('https://app.japra.com/api/health');

    $spoofedSurface->assertStatus(200)
        ->assertHeader('X-Japra-Session-Cookie', 'japra_erp_session');

    $this->withHeaders(['Host' => 'pos.japra.com'])
        ->getJson('https://pos.japra.com/api/health')
        ->assertStatus(200)
        ->assertHeader('X-Japra-Session-Cookie', 'japra_pos_session');

    $this->withHeaders(['Host' => 'admin.japra.com'])
        ->getJson('https://admin.japra.com/api/health')
        ->assertStatus(200)
        ->assertHeader('X-Japra-Session-Cookie', 'japra_admin_session');

    // 2. Sign up & authenticate tenant admin via session cookie
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Rina Security',
            'email' => 'rina@csrfhardening.co.id',
            'password' => 'StrongPass#2026!',
            'company_name' => 'PT CSRF Hardening',
            'selected_plan_intent' => 'business',
        ])
        ->assertStatus(201);

    $tenantId = (string) $signup->json('tenant.id');
    $userId = (string) $signup->json('user.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => (string) $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    // 3. Enforce CSRF validation explicitly in tests
    config(['japra.enforce_csrf_in_tests' => true]);

    // Obtain CSRF cookie from /sanctum/csrf-cookie
    $csrfResp = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get('https://app.japra.com/sanctum/csrf-cookie');
    $csrfResp->assertStatus(204);

    $xsrfCookie = collect($csrfResp->headers->getCookies())->first(
        static fn ($cookie): bool => $cookie->getName() === 'XSRF-TOKEN',
    );
    expect($xsrfCookie)->not->toBeNull();
    $rawXsrfValue = (string) $xsrfCookie->getValue();
    $xsrfHeaderValue = str_contains($rawXsrfValue, '|')
        ? CookieValuePrefix::remove(app('encrypter')->decrypt($rawXsrfValue, false))
        : $rawXsrfValue;

    // 3a. Cookie-auth PUT/PATCH without X-XSRF-TOKEN (even with spoofed Sec-Fetch-Site: same-origin) -> 419
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'Sec-Fetch-Site' => 'same-origin',
    ])->patchJson('https://app.japra.com/api/profile/security/name', [
        'full_name' => 'Rina Security Blocked',
    ])->assertStatus(419)
        ->assertJsonPath('error', 'CSRF_TOKEN_MISMATCH');

    // 3b. Cookie-auth mutation with invalid X-XSRF-TOKEN -> 419
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-XSRF-TOKEN' => 'tampered-xsrf-token',
    ])->patchJson('https://app.japra.com/api/profile/security/name', [
        'full_name' => 'Rina Security Tampered',
    ])->assertStatus(419);

    // 3c. Cookie-auth mutation WITH valid decrypted XSRF token succeeds
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-XSRF-TOKEN' => $xsrfHeaderValue,
    ])->patchJson('https://app.japra.com/api/profile/security/name', [
        'full_name' => 'Rina Security Verified',
    ])->assertStatus(200);

    // 3d. Xendit & Channel signed webhooks bypass CSRF cleanly (never 419)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => (string) config('services.xendit.callback_token'),
    ])->postJson('https://app.japra.com/api/webhooks/xendit', [
        'id' => 'evt-csrf-exempt-1',
        'event' => 'qr.payment',
    ])->assertStatus(202);

    $channelPayload = json_encode(['ordersn' => 'SHP-CSRF-1', 'shop_id' => 101], JSON_THROW_ON_ERROR);
    $channelSig = hash_hmac('sha256', $channelPayload, (string) config('services.channels.shopee.webhook_secret'));
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-Shopee-Signature' => $channelSig,
        'X-Webhook-Timestamp' => (string) time(),
    ])->postJson('https://app.japra.com/api/webhooks/channels/shopee', [
        'ordersn' => 'SHP-CSRF-1',
        'shop_id' => 101,
    ])->assertStatus(200);

    // 3e. Bearer token / POS DPoP stateless requests bypass CSRF (never 419)
    $bearerToken = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function () use ($userId): string {
        $u = User::on('pgsql_write')->findOrFail($userId);

        return $u->createToken('pos-stateless')->plainTextToken;
    });

    $this->withHeaders([
        'Host' => 'pos.japra.com',
        'Authorization' => "Bearer {$bearerToken}",
        'X-POS-DPoP' => base64_encode('{"ts":'.time().',"sig":"dummy"}'),
    ])->postJson('https://pos.japra.com/api/pos/devices/sandbox', [])
        ->assertStatus(422);
});

it('attaches full Security Headers on API responses and tightens CORS & tiered rate limiters (L2-NET-03 & L2-NET-04)', function (): void {
    // 1. Security Headers on HTTPS API responses
    $health = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/health');

    $health->assertStatus(200)
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('X-Frame-Options', 'DENY')
        ->assertHeader('Referrer-Policy', 'no-referrer')
        ->assertHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
        ->assertHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        ->assertHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

    // 2. Xendit webhook flood rate limiting (L2-NET-04)
    config(['japra.rate_limits.xendit_webhook_per_minute' => 2]);
    for ($i = 0; $i < 2; $i++) {
        $this->withHeaders([
            'Host' => 'app.japra.com',
            'X-CALLBACK-TOKEN' => 'wrong-secret',
        ])->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => "flood-{$i}"])
            ->assertStatus(401);
    }
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'wrong-secret',
    ])->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'flood-3'])
        ->assertStatus(429);

    // 3. auth-strict rate limiting on public auth endpoints
    config(['japra.rate_limits.auth_strict_per_minute' => 2]);
    for ($i = 0; $i < 2; $i++) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/forgot-password', [
                'email' => 'missing@example.com',
            ])->assertStatus(200);
    }
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/forgot-password', [
            'email' => 'missing@example.com',
        ])->assertStatus(429);

    // 4. Tiered api-write rate limiting on authenticated routes
    config(['japra.rate_limits.api_read_per_minute' => 2]);
    for ($i = 0; $i < 2; $i++) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->getJson('https://app.japra.com/api/auth/me')
            ->assertStatus(401);
    }
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/auth/me')
        ->assertStatus(429);

    // 5. Production CORS config never falls back to localhost when APP_ENV=production
    $corsScript = sprintf(
        'require %s; putenv("APP_ENV=production"); putenv("CORS_ALLOWED_ORIGINS"); $_ENV["APP_ENV"]="production"; $_SERVER["APP_ENV"]="production"; unset($_ENV["CORS_ALLOWED_ORIGINS"], $_SERVER["CORS_ALLOWED_ORIGINS"]); $cfg = require %s; echo json_encode($cfg);',
        var_export(base_path('vendor/autoload.php'), true),
        var_export(base_path('config/cors.php'), true),
    );
    $corsJson = shell_exec(PHP_BINARY.' -r '.escapeshellarg($corsScript));
    $prodCors = json_decode((string) $corsJson, true, 512, JSON_THROW_ON_ERROR);

    expect($prodCors['allowed_methods'])->not->toContain('*')
        ->and($prodCors['allowed_headers'])->not->toContain('*')
        ->and($prodCors['max_age'])->toBeGreaterThan(0);

    ProductionConfigGuard::assertProductionCorsOrigins($prodCors['allowed_origins']);
});

it('disables silent role permission fallback outside tests and blocks unpermitted roles at route middleware layer (L2-SEC-01)', function (): void {
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $roleId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => 'PT RBAC Strict',
        'display_name' => 'RBAC Strict',
        'slug' => 'rbac-strict',
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    $role = null;
    $user = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($tenantId, $buId, $branchId, $roleId, $userId, &$role): User {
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
            'code' => 'RBS1',
            'name' => 'Main Branch',
            'status' => 'ACTIVE',
        ]);

        // Seed a role with built-in code SALES_STAFF, intentionally WITHOUT any role_permission rows
        $role = Role::on('pgsql_write')->create([
            'id' => $roleId,
            'tenant_id' => $tenantId,
            'code' => 'SALES_STAFF',
            'name' => 'Sales Staff (Empty Bindings)',
            'is_built_in' => true,
            'base_built_in_code' => 'SALES_STAFF',
        ]);

        $user = User::on('pgsql_write')->create([
            'id' => $userId,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'full_name' => 'No Fallback User',
            'email' => 'nofallback@rbacstrict.co.id',
            'password_hash' => Hash::make('StrongPass#2026!'),
            'status' => 'ACTIVE',
        ]);

        $conn->table('role_user')->insert([
            'tenant_id' => $tenantId,
            'role_id' => $roleId,
            'user_id' => $userId,
        ]);

        return $user;
    });

    // 1. With fallback disabled (mirroring production behavior), OperationalAccessGuard MUST return false without DB role_permission row
    config(['japra.allow_test_permission_fallback' => false]);
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function () use ($user): void {
        expect(app(OperationalAccessGuard::class)->hasAnyPermission($user, ['sales.view']))->toBeFalse();
    });

    // 2. Request to protected operational routes fails with 403 INSUFFICIENT_PERMISSION at route middleware level
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => 'nofallback@rbacstrict.co.id',
            'password' => 'StrongPass#2026!',
        ])
        ->assertStatus(200);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/sales/orders')
        ->assertStatus(403)
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/manufacturing/boms')
        ->assertStatus(403)
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    $auditCount = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('activity_logs')
        ->where('tenant_id', $tenantId)
        ->where('event_type', 'RBAC_FORBIDDEN')
        ->count());
    expect($auditCount)->toBe(2);

    // 3. Granting explicit role_permission row for manufacturing.view unblocks /api/manufacturing/boms cleanly
    $mfgPermId = DB::connection('pgsql_super_admin')->table('permissions')
        ->where('code', 'manufacturing.view')
        ->value('id');
    expect($mfgPermId)->not->toBeNull();

    DB::connection('pgsql_super_admin')->table('role_permission')->insert([
        'role_id' => $roleId,
        'permission_id' => $mfgPermId,
    ]);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/manufacturing/boms')
        ->assertStatus(200);
});
