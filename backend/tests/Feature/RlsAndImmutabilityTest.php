<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped(
            'PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet. '
            .'Run: psql -h 127.0.0.1 -p 5432 -U postgres -f backend/database/sql/00_bootstrap_roles.sql'
        );
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
});

it('enforces FORCE ROW LEVEL SECURITY isolation across tenants and 9 PostgreSQL roles', function (): void {
    $tenantA = RlsAndSodTestHarness::uuid7();
    $tenantB = RlsAndSodTestHarness::uuid7();
    $buA = RlsAndSodTestHarness::uuid7();
    $buB = RlsAndSodTestHarness::uuid7();
    $branchA = RlsAndSodTestHarness::uuid7();
    $branchB = RlsAndSodTestHarness::uuid7();
    $userA = RlsAndSodTestHarness::uuid7();
    $userB = RlsAndSodTestHarness::uuid7();

    // Seed two tenants via app_super_admin
    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        [
            'id' => $tenantA,
            'legal_name' => 'PT Alpha Nusantara',
            'display_name' => 'Alpha',
            'slug' => 'alpha-test',
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
        ],
        [
            'id' => $tenantB,
            'legal_name' => 'CV Beta Makmur',
            'display_name' => 'Beta',
            'slug' => 'beta-test',
            'entity_type' => 'CV',
            'sod_profile' => 'LIGHT',
        ],
    ]);

    foreach ([[$tenantA, $buA, $branchA, $userA, 'alpha@example.com', 'ALF-01'], [$tenantB, $buB, $branchB, $userB, 'beta@example.com', 'BET-01']] as [$tid, $buid, $brid, $uid, $email, $staffId]) {
        RlsAndSodTestHarness::runAsRole('pgsql_write', $tid, function ($conn) use ($tid, $buid, $brid, $uid, $email, $staffId): void {
            $conn->table('business_units')->insert([
                'id' => $buid,
                'tenant_id' => $tid,
                'name' => 'Retail Unit',
                'unit_type' => 'RETAIL',
            ]);
            $conn->table('branches')->insert([
                'id' => $brid,
                'tenant_id' => $tid,
                'business_unit_id' => $buid,
                'code' => 'HQ',
                'name' => 'Main Branch',
            ]);
            $conn->table('users')->insert([
                'id' => $uid,
                'tenant_id' => $tid,
                'branch_id' => $brid,
                'full_name' => 'Admin User',
                'email' => $email,
                'staff_id' => $staffId,
                'password_hash' => 'hashed-secret',
            ]);
        });
    }

    // 1. app_runtime with NO app.current_tenant_id MUST return 0 rows
    $zeroRows = RlsAndSodTestHarness::runAsRole('pgsql_write', null, fn ($conn) => $conn->table('users')->count());
    expect($zeroRows)->toBe(0);

    // 2. app_runtime scoped to Tenant A MUST only see Tenant A
    $tenantAUsers = RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, fn ($conn) => $conn->table('users')->pluck('id')->all());
    expect($tenantAUsers)->toBe([$userA]);

    // 3. app_auth_lookup pre-login Tab 1 & Tab 2 lookup succeeds under FORCE RLS
    $lookupUser = DB::connection('pgsql_auth_lookup')
        ->table('users')
        ->select(['id', 'tenant_id', 'email'])
        ->where('email', 'alpha@example.com')
        ->first();
    expect($lookupUser)->not->toBeNull()
        ->and($lookupUser->tenant_id)->toBe($tenantA);

    // 4. app_platform_cms and app_platform_auth have 0 access to tenant tables
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => DB::connection('pgsql_platform_cms')->table('users')->count(),
        'permission denied'
    );
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => DB::connection('pgsql_platform_auth')->table('branches')->count(),
        'permission denied'
    );

    // 5. app_audit_writer persists immutable activity_logs independently of main transaction rollback
    $auditId = RlsAndSodTestHarness::uuid7();
    RlsAndSodTestHarness::runAsRole('pgsql_audit', $tenantA, function ($conn) use ($auditId, $tenantA, $branchA, $userA): void {
        $conn->table('activity_logs')->insert([
            'id' => $auditId,
            'tenant_id' => $tenantA,
            'branch_id' => $branchA,
            'actor_id' => $userA,
            'event_type' => 'SOD_BLOCK',
            'rule_code' => 'SOD_SELF_APPROVAL',
            'audit_metadata' => json_encode(['actor_name' => 'Budi Santoso'], JSON_THROW_ON_ERROR),
            'is_sample_data' => true,
        ]);
    });

    // 6. Immutability trigger blocks UPDATE/DELETE/TRUNCATE by app_runtime
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, fn ($conn) => $conn->table('activity_logs')->where('id', $auditId)->delete()),
        'permission denied'
    );

    // 7. app_compliance_worker can redact activity_logs JSONB PII, but cannot tamper with event_type/rule_code
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => RlsAndSodTestHarness::runAsRole(
            'pgsql_compliance',
            $tenantA,
            fn ($conn) => $conn->table('activity_logs')->where('id', $auditId)->update(['event_type' => 'TAMPERED']),
            ['app.allow_pii_redaction' => 'true']
        ),
        'Audit integrity violation on activity_logs'
    );

    RlsAndSodTestHarness::runAsRole(
        'pgsql_compliance',
        $tenantA,
        fn ($conn) => $conn->table('activity_logs')->where('id', $auditId)->update([
            'audit_metadata' => json_encode(['actor_name' => 'Redacted-0196'], JSON_THROW_ON_ERROR),
        ]),
        ['app.allow_pii_redaction' => 'true']
    );

    // 8. app_compliance_worker can purge is_sample_data = true rows during Trial, but NOT real rows
    $realAuditId = RlsAndSodTestHarness::uuid7();
    RlsAndSodTestHarness::runAsRole('pgsql_audit', $tenantA, function ($conn) use ($realAuditId, $tenantA, $branchA, $userA): void {
        $conn->table('activity_logs')->insert([
            'id' => $realAuditId,
            'tenant_id' => $tenantA,
            'branch_id' => $branchA,
            'actor_id' => $userA,
            'event_type' => 'SOD_BLOCK',
            'rule_code' => 'HARD_CAP_EXCEEDED',
            'is_sample_data' => false,
        ]);
    });

    RlsAndSodTestHarness::runAsRole(
        'pgsql_compliance',
        $tenantA,
        fn ($conn) => $conn->table('activity_logs')->where('id', $auditId)->delete(),
        ['app.allow_sample_data_purge' => 'true']
    );

    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => RlsAndSodTestHarness::runAsRole(
            'pgsql_compliance',
            $tenantA,
            fn ($conn) => $conn->table('activity_logs')->where('id', $realAuditId)->delete(),
            ['app.allow_sample_data_purge' => 'true']
        ),
        'Zero Hard-Delete violation'
    );

    // 9. DEFERRABLE GL balance trigger rejects unbalanced journal_entries and accepts balanced ones
    $coaCash = RlsAndSodTestHarness::uuid7();
    $coaRev = RlsAndSodTestHarness::uuid7();
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function ($conn) use ($tenantA, $branchA, $coaCash, $coaRev): void {
        $conn->table('chart_of_accounts')->insert([
            ['id' => $coaCash, 'tenant_id' => $tenantA, 'branch_id' => $branchA, 'code' => '1101', 'name' => 'Kas', 'account_type' => 'ASSET'],
            ['id' => $coaRev, 'tenant_id' => $tenantA, 'branch_id' => $branchA, 'code' => '4101', 'name' => 'Penjualan', 'account_type' => 'REVENUE'],
        ]);
    });

    RlsAndSodTestHarness::assertQueryFailsWith(function () use ($tenantA, $branchA, $userA, $coaCash): void {
        RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function ($conn) use ($tenantA, $branchA, $userA, $coaCash): void {
            $jeId = RlsAndSodTestHarness::uuid7();
            $conn->table('journal_entries')->insert([
                'id' => $jeId,
                'tenant_id' => $tenantA,
                'branch_id' => $branchA,
                'journal_number' => 'JE-UNBALANCED-1',
                'source_type' => 'MANUAL',
                'posting_date' => '2026-11-25',
                'transaction_date' => now()->toIso8601String(),
                'description' => 'Unbalanced test',
                'created_by' => $userA,
            ]);
            $conn->table('journal_entry_lines')->insert([
                'id' => RlsAndSodTestHarness::uuid7(),
                'tenant_id' => $tenantA,
                'journal_entry_id' => $jeId,
                'coa_id' => $coaCash,
                'debit' => 100000,
                'credit' => 0,
            ]);
        });
    }, 'Unbalanced journal entry');

    // Balanced journal succeeds
    $balancedJeId = RlsAndSodTestHarness::uuid7();
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function ($conn) use ($balancedJeId, $tenantA, $branchA, $userA, $coaCash, $coaRev): void {
        $conn->table('journal_entries')->insert([
            'id' => $balancedJeId,
            'tenant_id' => $tenantA,
            'branch_id' => $branchA,
            'journal_number' => 'JE-BALANCED-1',
            'source_type' => 'POS_ORDER',
            'posting_date' => '2026-11-25',
            'transaction_date' => now()->toIso8601String(),
            'description' => 'Balanced test',
            'created_by' => $userA,
        ]);
        $conn->table('journal_entry_lines')->insert([
            ['id' => RlsAndSodTestHarness::uuid7(), 'tenant_id' => $tenantA, 'journal_entry_id' => $balancedJeId, 'coa_id' => $coaCash, 'debit' => 50000, 'credit' => 0],
            ['id' => RlsAndSodTestHarness::uuid7(), 'tenant_id' => $tenantA, 'journal_entry_id' => $balancedJeId, 'coa_id' => $coaRev, 'debit' => 0, 'credit' => 50000],
        ]);
    });

    // 10. SECURITY DEFINER resolve_xendit_webhook_tenant resolves via sub-account & fails closed on cross-tenant mismatch
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantA, function ($conn) use ($tenantA): void {
        $conn->table('tenant_payment_configs')->insert([
            'id' => RlsAndSodTestHarness::uuid7(),
            'tenant_id' => $tenantA,
            'xendit_sub_account_id' => 'xen_sub_alpha_001',
        ]);
    });
    RlsAndSodTestHarness::runAsRole('pgsql_write', $tenantB, function ($conn) use ($tenantB, $branchB): void {
        $conn->table('payment_transactions')->insert([
            'id' => RlsAndSodTestHarness::uuid7(),
            'tenant_id' => $tenantB,
            'branch_id' => $branchB,
            'reference_type' => 'POS_CHECKOUT_INTENT',
            'reference_id' => RlsAndSodTestHarness::uuid7(),
            'xendit_id' => 'qr_beta_001',
            'xendit_external_id' => 'jpr-qris-beta-001',
            'payment_method' => 'QRIS',
            'gross_amount' => 10000,
            'fee_amount' => 70,
            'net_amount' => 9930,
            'status' => 'PENDING',
        ]);
    });

    $resolvedAlpha = DB::connection('pgsql_write')->selectOne(
        'SELECT resolve_xendit_webhook_tenant(?, ?, ?) AS tenant_id',
        ['xen_sub_alpha_001', null, null]
    );
    expect($resolvedAlpha->tenant_id)->toBe($tenantA);

    // Cross-tenant spoof (Alpha sub-account + Beta external_id) MUST fail-closed (NULL)
    $spoofed = DB::connection('pgsql_write')->selectOne(
        'SELECT resolve_xendit_webhook_tenant(?, ?, ?) AS tenant_id',
        ['xen_sub_alpha_001', 'jpr-qris-beta-001', null]
    );
    expect($spoofed->tenant_id)->toBeNull();
});

