<?php

declare(strict_types=1);

use App\Attributes\RequiresPrimaryRead;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\TenantContext;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Tests\Support\OctaneStateLeakHarness;
use Tests\Support\RlsAndSodTestHarness;

final class OctaneDiagnosticController
{
    public function readOnlyProbe(TenantContext $context): JsonResponse
    {
        $readOnly = DB::selectOne('SHOW transaction_read_only');
        $tenantSetting = DB::selectOne("SELECT current_setting('app.current_tenant_id', true) AS tid");
        $userIds = DB::table('users')->pluck('id')->all();

        return response()->json([
            'connection' => $context->connectionName(),
            'transaction_read_only' => $readOnly->transaction_read_only ?? null,
            'rls_tenant_id' => $tenantSetting->tid ?? null,
            'visible_user_ids' => $userIds,
        ]);
    }

    #[RequiresPrimaryRead]
    public function primaryReadProbe(TenantContext $context): JsonResponse
    {
        $readOnly = DB::selectOne('SHOW transaction_read_only');

        return response()->json([
            'connection' => $context->connectionName(),
            'transaction_read_only' => $readOnly->transaction_read_only ?? null,
        ]);
    }

    public function mutateProbe(Request $request, TenantContext $context): JsonResponse
    {
        $supplierId = RlsAndSodTestHarness::uuid7();
        DB::table('suppliers')->insert([
            'id' => $supplierId,
            'tenant_id' => $context->tenantId(),
            'code' => 'SUP-'.substr($supplierId, 0, 8),
            'name' => 'Probe Supplier',
        ]);

        if ($request->boolean('force_fail')) {
            app(SecurityAuditLogger::class)->logTenantEvent(
                tenantId: (string) $context->tenantId(),
                branchId: $context->branchId(),
                actorId: $context->userId(),
                eventType: 'SOD_BLOCK',
                ruleCode: 'SOD_SELF_APPROVAL',
                auditMetadata: ['probe_supplier_id' => $supplierId],
            );

            return response()->json(['status' => 'blocked', 'supplier_id' => $supplierId], 422);
        }

        return response()->json(['status' => 'ok', 'supplier_id' => $supplierId], 201);
    }
}

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();

    Route::prefix('api/_test')
        ->middleware(['api', 'auth:sanctum,web', 'tenant.scope'])
        ->group(function (): void {
            Route::get('/read-only', [OctaneDiagnosticController::class, 'readOnlyProbe']);
            Route::get('/primary-read', [OctaneDiagnosticController::class, 'primaryReadProbe']);
            Route::post('/mutate', [OctaneDiagnosticController::class, 'mutateProbe']);
        });
});

it('isolates Host-Only cookies across domains on the same Octane worker and rejects untrusted hosts', function (): void {
    $kernel = app(Kernel::class);

    // 1. ERP host -> japra_erp_session + no-store
    $erpResp = OctaneStateLeakHarness::dispatchOnSameWorker($kernel, 'GET', '/api/health', 'app.japra.com');
    expect($erpResp->getStatusCode())->toBe(200)
        ->and($erpResp->headers->get('X-Japra-Session-Cookie'))->toBe('japra_erp_session')
        ->and($erpResp->headers->get('Cache-Control'))->toContain('no-store');
    OctaneStateLeakHarness::assertCleanWorkerState();

    // 2. Admin host on SAME worker -> japra_admin_session
    $adminResp = OctaneStateLeakHarness::dispatchOnSameWorker($kernel, 'GET', '/api/health', 'admin.japra.com');
    expect($adminResp->getStatusCode())->toBe(200)
        ->and($adminResp->headers->get('X-Japra-Session-Cookie'))->toBe('japra_admin_session');
    OctaneStateLeakHarness::assertCleanWorkerState();

    // 3. Untrusted host -> 400 Bad Request
    $evilResp = OctaneStateLeakHarness::dispatchOnSameWorker($kernel, 'GET', '/api/health', 'evil.attacker.test');
    expect($evilResp->getStatusCode())->toBe(400);
    OctaneStateLeakHarness::assertCleanWorkerState();
});

it('prevents cross-tenant state leaks, enforces Light CQRS + stickiness + Bearer token on pgsql_read without SQLSTATE 25006', function (): void {
    $tenantA = RlsAndSodTestHarness::uuid7();
    $tenantB = RlsAndSodTestHarness::uuid7();
    $userAId = RlsAndSodTestHarness::uuid7();
    $userBId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        [
            'id' => $tenantA,
            'legal_name' => 'PT Alpha',
            'display_name' => 'Alpha',
            'slug' => 'alpha-oct',
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
        ],
        [
            'id' => $tenantB,
            'legal_name' => 'PT Beta',
            'display_name' => 'Beta',
            'slug' => 'beta-oct',
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
        ],
    ]);

    $tokenA = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function () use ($tenantA, $userAId): string {
        $user = User::on('pgsql_write')->create([
            'id' => $userAId,
            'tenant_id' => $tenantA,
            'full_name' => 'Admin Alpha',
            'email' => 'alpha@octane.test',
            'password_hash' => Hash::make('StrongPass123!'),
            'status' => 'ACTIVE',
        ]);

        return $user->createToken('test-alpha')->plainTextToken;
    });

    $tokenB = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantB, function () use ($tenantB, $userBId): string {
        $user = User::on('pgsql_write')->create([
            'id' => $userBId,
            'tenant_id' => $tenantB,
            'full_name' => 'Admin Beta',
            'email' => 'beta@octane.test',
            'password_hash' => Hash::make('StrongPass123!'),
            'status' => 'ACTIVE',
        ]);

        return $user->createToken('test-beta')->plainTextToken;
    });

    $kernel = app(Kernel::class);

    // 1. Tenant A GET with Sanctum Bearer token -> routes to pgsql_read (READ ONLY), ZERO SQLSTATE 25006!
    $respA = OctaneStateLeakHarness::dispatchOnSameWorker(
        $kernel,
        'GET',
        '/api/_test/read-only',
        'app.japra.com',
        headers: ['Authorization' => "Bearer {$tokenA}"],
    );
    $bodyA = json_decode((string) $respA->getContent(), true, 512, JSON_THROW_ON_ERROR);
    expect($respA->getStatusCode())->toBe(200)
        ->and($bodyA['connection'])->toBe('pgsql_read')
        ->and($bodyA['transaction_read_only'])->toBe('on')
        ->and($bodyA['rls_tenant_id'])->toBe($tenantA)
        ->and($bodyA['visible_user_ids'])->toBe([$userAId]);
    OctaneStateLeakHarness::assertCleanWorkerState();

    // 2. Immediately dispatch Tenant B on SAME worker -> zero leak from Tenant A!
    $respB = OctaneStateLeakHarness::dispatchOnSameWorker(
        $kernel,
        'GET',
        '/api/_test/read-only',
        'app.japra.com',
        headers: ['Authorization' => "Bearer {$tokenB}"],
    );
    $bodyB = json_decode((string) $respB->getContent(), true, 512, JSON_THROW_ON_ERROR);
    expect($respB->getStatusCode())->toBe(200)
        ->and($bodyB['rls_tenant_id'])->toBe($tenantB)
        ->and($bodyB['visible_user_ids'])->toBe([$userBId]);
    OctaneStateLeakHarness::assertCleanWorkerState();

    // 3. #[RequiresPrimaryRead] GET routes directly to pgsql_write (read_only = off)
    $primaryResp = OctaneStateLeakHarness::dispatchOnSameWorker(
        $kernel,
        'GET',
        '/api/_test/primary-read',
        'app.japra.com',
        headers: ['Authorization' => "Bearer {$tokenA}"],
    );
    $primaryBody = json_decode((string) $primaryResp->getContent(), true, 512, JSON_THROW_ON_ERROR);
    expect($primaryResp->getStatusCode())->toBe(200)
        ->and($primaryBody['connection'])->toBe('pgsql_write')
        ->and($primaryBody['transaction_read_only'])->toBe('off');
    OctaneStateLeakHarness::assertCleanWorkerState();

    // 4. POST mutation commits on pgsql_write and activates rw_stickiness:{tenant}:{user}
    $mutateResp = OctaneStateLeakHarness::dispatchOnSameWorker(
        $kernel,
        'POST',
        '/api/_test/mutate',
        'app.japra.com',
        payload: ['force_fail' => false],
        headers: ['Authorization' => "Bearer {$tokenA}"],
    );
    expect($mutateResp->getStatusCode())->toBe(201)
        ->and($mutateResp->headers->get('X-Japra-Connection'))->toBe('pgsql_write');
    OctaneStateLeakHarness::assertCleanWorkerState();

    // Immediate subsequent GET for Tenant A is routed to pgsql_write due to Read-After-Write stickiness!
    $stickyRead = OctaneStateLeakHarness::dispatchOnSameWorker(
        $kernel,
        'GET',
        '/api/_test/read-only',
        'app.japra.com',
        headers: ['Authorization' => "Bearer {$tokenA}"],
    );
    $stickyBody = json_decode((string) $stickyRead->getContent(), true, 512, JSON_THROW_ON_ERROR);
    expect($stickyRead->getStatusCode())->toBe(200)
        ->and($stickyBody['connection'])->toBe('pgsql_write');
    OctaneStateLeakHarness::assertCleanWorkerState();
});

it('rolls back main pgsql_write transaction on 422 while preserving pgsql_audit logs, and enforces SUPPORT_SESSION_READ_ONLY', function (): void {
    $tenantId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => 'PT Audit Guard',
        'display_name' => 'Audit Guard',
        'slug' => 'audit-guard',
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
    ]);

    $user = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function () use ($tenantId, $userId): User {
        return User::on('pgsql_write')->create([
            'id' => $userId,
            'tenant_id' => $tenantId,
            'full_name' => 'Admin Guard',
            'email' => 'guard@audit.test',
            'password_hash' => Hash::make('StrongPass123!'),
            'status' => 'ACTIVE',
        ]);
    });
    $token = $user->createToken('audit-test')->plainTextToken;

    // 1. HTTP 422 rolls back suppliers insert, yet SecurityAuditLogger persists activity_logs via pgsql_audit
    $failResp = $this->withHeaders([
        'Host' => 'app.japra.com',
        'Authorization' => "Bearer {$token}",
    ])->postJson('https://app.japra.com/api/_test/mutate', ['force_fail' => true]);

    $failResp->assertStatus(422);

    $supplierCount = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('suppliers')->count());
    $auditCount = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, fn ($c) => $c->table('activity_logs')->where('rule_code', 'SOD_SELF_APPROVAL')->count());

    expect($supplierCount)->toBe(0)
        ->and($auditCount)->toBe(1);

    // 2. Active Support Session blocks POST mutation with 403 SUPPORT_SESSION_READ_ONLY + persists audit log
    $supportResp = $this->actingAs($user, 'web')
        ->withSession([
            'auth_tenant_id' => $tenantId,
            'auth_context_version' => 1,
            'support_session' => [
                'staff_name' => 'Support Engineer Rani',
                'expires_at' => now()->addMinutes(30)->toIso8601String(),
            ],
        ])
        ->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/_test/mutate');

    $supportResp->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUPPORT_SESSION_READ_ONLY')
        ->assertJsonPath('response_category', 'BLOCK');

    $supportAuditCount = RlsAndSodTestHarness::runAsRole(
        'pgsql_write',
        $tenantId,
        fn ($c) => $c->table('activity_logs')->where('rule_code', 'SUPPORT_SESSION_READ_ONLY')->count(),
    );
    expect($supportAuditCount)->toBe(1);
});

