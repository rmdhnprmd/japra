<?php

declare(strict_types=1);

use App\Services\Notifications\NotificationDispatcher;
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

it('enforces RLS isolation, user scoping, approval notifications, and read endpoints', function (): void {
    // 1. Bootstrap Tenant A & Tenant Admin
    $signupA = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Admin Notif A',
            'email' => 'notif.a@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Notif A',
        ]);
    $signupA->assertStatus(201);
    $tenantA = (string) $signupA->json('tenant.id');
    $adminA = (string) $signupA->json('user.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signupA->json('handoff_code'),
        ])
        ->assertStatus(200);

    // 2. Dispatch two notifications for Admin A, and ensure RLS isolates Tenant B
    $tenantB = RlsAndSodTestHarness::uuid7();
    $userB = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantB,
        'legal_name' => 'CV Notif B',
        'display_name' => 'Notif B',
        'slug' => 'notif-b',
        'entity_type' => 'CV',
        'sod_profile' => 'LIGHT',
    ]);
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantB, function ($conn) use ($tenantB, $userB): void {
        $conn->table('users')->insert([
            'id' => $userB,
            'tenant_id' => $tenantB,
            'full_name' => 'User B',
            'email' => 'user.b@japratest.co.id',
            'password_hash' => 'secret',
        ]);
    });

    /** @var NotificationDispatcher $dispatcher */
    $dispatcher = app(NotificationDispatcher::class);

    $idsA = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function () use ($dispatcher, $tenantA, $adminA): array {
        $first = $dispatcher->notifyUsers($tenantA, [$adminA], [
            'category' => 'APPROVAL',
            'severity' => 'WARNING',
            'title' => 'Perlu Keputusan Tier 2: PO-001',
            'body' => 'Purchase Order melebihi batas manajer.',
            'action_url' => '/approvals',
        ]);
        $second = $dispatcher->notifyUsers($tenantA, [$adminA], [
            'category' => 'SECURITY',
            'severity' => 'INFO',
            'title' => 'Audit Keamanan',
            'body' => 'Notifikasi kedua untuk pengujian.',
            'action_url' => '/profile/security',
        ]);

        return [$first[0], $second[0]];
    });

    $idsB = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantB, function () use ($dispatcher, $tenantB, $userB): array {
        return $dispatcher->notifyUsers($tenantB, [$userB], [
            'category' => 'SYSTEM',
            'severity' => 'INFO',
            'title' => 'Tenant B Only',
            'body' => 'Should never leak to Tenant A.',
        ]);
    });

    // Platform auth role has zero access to notifications
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => DB::connection('pgsql_platform_auth')->table('notifications')->count(),
        'permission denied'
    );

    // 3. List notifications as Admin A
    $indexRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/notifications');
    $indexRes->assertStatus(200)
        ->assertJsonPath('unread_count', 2);

    $returnedIds = array_column($indexRes->json('notifications'), 'id');
    expect($returnedIds)->toContain($idsA[0], $idsA[1])
        ->and($returnedIds)->not->toContain($idsB[0]);

    // 4. Cannot mark Tenant B's notification as read
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/notifications/{$idsB[0]}/read")
        ->assertStatus(404);

    // 5. Mark single notification read
    $markOne = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/notifications/{$idsA[0]}/read");
    $markOne->assertStatus(200)
        ->assertJsonPath('unread_count', 1);

    // 6. Mark all remaining notifications read
    $markAll = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/notifications/read-all');
    $markAll->assertStatus(200)
        ->assertJsonPath('marked_count', 1)
        ->assertJsonPath('unread_count', 0);
});

it('supports 3-tier notification targeting: branch-wide, role-scoped, and personal read state', function (): void {
    $signup = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Owner Cabang',
            'email' => 'owner.scope@japratest.co.id',
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Scope Test',
        ]);
    $signup->assertStatus(201);
    $tenantId = (string) $signup->json('tenant.id');
    $adminId = (string) $signup->json('user.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $unitId = RlsAndSodTestHarness::uuid7();
    $branch1Id = RlsAndSodTestHarness::uuid7();
    $branch2Id = RlsAndSodTestHarness::uuid7();

    $bm1Id = RlsAndSodTestHarness::uuid7();
    $warehouse1Id = RlsAndSodTestHarness::uuid7();
    $cashier1Id = RlsAndSodTestHarness::uuid7();
    $accountant1Id = RlsAndSodTestHarness::uuid7();
    $warehouse2Id = RlsAndSodTestHarness::uuid7();

    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use (
        $tenantId,
        $unitId,
        $branch1Id,
        $branch2Id,
        $bm1Id,
        $warehouse1Id,
        $cashier1Id,
        $accountant1Id,
        $warehouse2Id,
    ): void {
        $conn->table('business_units')->insert([
            'id' => $unitId,
            'tenant_id' => $tenantId,
            'name' => 'Unit Scope',
            'unit_type' => 'RETAIL',
            'status' => 'ACTIVE',
        ]);

        $conn->table('branches')->insert([
            [
                'id' => $branch1Id,
                'tenant_id' => $tenantId,
                'business_unit_id' => $unitId,
                'code' => 'CB-01',
                'name' => 'Cabang Satu',
                'timezone' => 'Asia/Jakarta',
                'status' => 'ACTIVE',
            ],
            [
                'id' => $branch2Id,
                'tenant_id' => $tenantId,
                'business_unit_id' => $unitId,
                'code' => 'CB-02',
                'name' => 'Cabang Dua',
                'timezone' => 'Asia/Jakarta',
                'status' => 'ACTIVE',
            ],
        ]);

        $roles = $conn->table('roles')
            ->where('tenant_id', $tenantId)
            ->pluck('id', 'code');

        $users = [
            ['id' => $bm1Id, 'branch_id' => $branch1Id, 'name' => 'BM Satu', 'email' => 'bm1@japratest.co.id', 'role' => 'BRANCH_MANAGER'],
            ['id' => $warehouse1Id, 'branch_id' => $branch1Id, 'name' => 'Warehouse Satu', 'email' => 'wh1@japratest.co.id', 'role' => 'WAREHOUSE_STAFF'],
            ['id' => $cashier1Id, 'branch_id' => $branch1Id, 'name' => 'Cashier Satu', 'email' => 'cs1@japratest.co.id', 'role' => 'CASHIER'],
            ['id' => $accountant1Id, 'branch_id' => $branch1Id, 'name' => 'Accountant Satu', 'email' => 'ac1@japratest.co.id', 'role' => 'ACCOUNTANT'],
            ['id' => $warehouse2Id, 'branch_id' => $branch2Id, 'name' => 'Warehouse Dua', 'email' => 'wh2@japratest.co.id', 'role' => 'WAREHOUSE_STAFF'],
        ];

        foreach ($users as $u) {
            $conn->table('users')->insert([
                'id' => $u['id'],
                'tenant_id' => $tenantId,
                'branch_id' => $u['branch_id'],
                'full_name' => $u['name'],
                'email' => $u['email'],
                'password_hash' => 'secret',
                'status' => 'ACTIVE',
            ]);

            if (isset($roles[$u['role']])) {
                $conn->table('role_user')->insert([
                    'tenant_id' => $tenantId,
                    'user_id' => $u['id'],
                    'role_id' => $roles[$u['role']],
                ]);
            }
        }
    });

    /** @var NotificationDispatcher $dispatcher */
    $dispatcher = app(NotificationDispatcher::class);

    // 1. Branch-wide notification for Branch 1 (excluding accountant1 who triggered it)
    $branchNotifIds = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function () use ($dispatcher, $tenantId, $branch1Id, $accountant1Id): array {
        return $dispatcher->notifyBranchMembers($tenantId, $branch1Id, [
            'category' => 'SYSTEM',
            'severity' => 'INFO',
            'title' => 'Periode Akuntansi Dikunci: 2026-11',
            'body' => 'Periode November cabang Satu dikunci.',
            'action_url' => '/dashboard',
        ], excludeUserId: $accountant1Id);
    });

    expect($branchNotifIds)->toHaveCount(3);

    // 2. Role-scoped alert for BRANCH_MANAGER in Branch 1 + TENANT_ADMIN
    $roleNotifIds = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function () use ($dispatcher, $tenantId, $branch1Id): array {
        return $dispatcher->notifyRoles($tenantId, ['BRANCH_MANAGER'], [
            'category' => 'POS_SYNC',
            'severity' => 'WARNING',
            'title' => 'Sinkronisasi POS Gagal',
            'body' => 'Ada struk gagal sync di Cabang Satu.',
            'action_url' => '/pos',
        ], branchId: $branch1Id, includeTenantAdmins: true);
    });

    expect($roleNotifIds)->toHaveCount(2);

    // Verify visibility per user
    $rowsByUser = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($tenantId): array {
        return $conn->table('notifications')
            ->where('tenant_id', $tenantId)
            ->get()
            ->groupBy('user_id')
            ->map(static fn ($items) => $items->values()->all())
            ->all();
    });

    // Warehouse 1 & Cashier 1 only see the BRANCH notification (not the ROLE POS_SYNC alert)
    expect($rowsByUser[$warehouse1Id] ?? [])->toHaveCount(1)
        ->and(json_decode($rowsByUser[$warehouse1Id][0]->metadata, true)['scope'])->toBe('BRANCH')
        ->and($rowsByUser[$cashier1Id] ?? [])->toHaveCount(1)
        ->and(json_decode($rowsByUser[$cashier1Id][0]->metadata, true)['scope'])->toBe('BRANCH');

    // BM 1 sees both BRANCH and ROLE notifications
    expect($rowsByUser[$bm1Id] ?? [])->toHaveCount(2);

    // Admin sees only the ROLE notification (includeTenantAdmins: true on notifyRoles)
    expect($rowsByUser[$adminId] ?? [])->toHaveCount(1)
        ->and(json_decode($rowsByUser[$adminId][0]->metadata, true)['scope'])->toBe('ROLE');

    // Accountant 1 (actor excluded) and Warehouse 2 (other branch) see zero
    expect($rowsByUser[$accountant1Id] ?? [])->toHaveCount(0)
        ->and($rowsByUser[$warehouse2Id] ?? [])->toHaveCount(0);

    // Independent per-user read state: Warehouse 1 reads theirs, Cashier 1 remains unread
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($warehouse1Id): void {
        $conn->table('notifications')
            ->where('user_id', $warehouse1Id)
            ->update(['read_at' => now()]);
    });

    $cashierUnread = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantId, function ($conn) use ($cashier1Id): int {
        return $conn->table('notifications')
            ->where('user_id', $cashier1Id)
            ->whereNull('read_at')
            ->count();
    });

    expect($cashierUnread)->toBe(1);
});
