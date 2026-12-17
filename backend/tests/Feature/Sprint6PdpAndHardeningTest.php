<?php

declare(strict_types=1);

use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Models\User;
use App\Services\Auth\TenantSessionService;
use App\Services\Compliance\EscalationFatigueService;
use App\Services\Compliance\PiiPseudonymizationService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
});

function seedTenantAdminForPdp(string $slug, string $email): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $userId = RlsAndSodTestHarness::uuid7();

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

    DB::connection('pgsql_super_admin')->table('business_units')->insert([
        'id' => $buId,
        'tenant_id' => $tenantId,
        'name' => 'Default BU',
        'unit_type' => 'RETAIL',
    ]);

    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'HQ',
        'name' => 'Headquarters',
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $userId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Tenant Admin',
        'email' => $email,
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);

    $roleId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('roles')->insert([
        'id' => $roleId,
        'tenant_id' => $tenantId,
        'code' => 'TENANT_ADMIN',
        'name' => 'Tenant Admin',
        'is_built_in' => true,
        'base_built_in_code' => 'TENANT_ADMIN',
    ]);

    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'tenant_id' => $tenantId,
        'role_id' => $roleId,
        'user_id' => $userId,
    ]);

    $user = User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('pdp-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'user_id' => $userId,
        'headers' => ['Authorization' => "Bearer {$token}"],
    ];
}

it('executes UU PDP export, pseudonymization via pgsql_compliance, AES-256-GCM tax vault, and RoPA with RLS isolation', function (): void {
    $ctx = seedTenantAdminForPdp('pdp-alpha', 'admin@pdp-alpha.test');
    $customerId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'CUST-001',
        'name' => 'Siti Rahmawati',
        'contact_email' => 'siti@example.com',
        'phone_number' => '+628123456789',
    ]);

    // Seed an immutable activity_log targeting this customer to verify trigger allows JSONB redaction only
    DB::connection('pgsql_super_admin')->table('activity_logs')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'actor_id' => $ctx['user_id'],
        'event_type' => 'CUSTOMER_CREATED',
        'target_type' => 'customer',
        'target_id' => $customerId,
        'audit_metadata' => json_encode(['note' => 'Initial customer record']),
    ]);

    // 1. Export subject PII
    $export = $this->withHeaders($ctx['headers'])
        ->postJson('/api/workspace/compliance/pdp/export', [
            'subject_type' => 'CUSTOMER',
            'subject_id' => $customerId,
        ])
        ->assertCreated();

    expect($export->json('exported_data.name'))->toBe('Siti Rahmawati')
        ->and($export->json('status'))->toBe('COMPLETED');

    // 2. Right-to-Erasure -> Pseudonymization + UU KUP 10-year AES-256-GCM Tax Vault
    $erasure = $this->withHeaders($ctx['headers'])
        ->postJson('/api/workspace/compliance/pdp/erasure', [
            'subject_type' => 'CUSTOMER',
            'subject_id' => $customerId,
            'tax_data' => ['nik' => '3171012345678901', 'npwp' => '09.254.294.3-407.000'],
        ])
        ->assertCreated();

    expect($erasure->json('legal_override_applied'))->toBeTrue()
        ->and(strlen((string) $erasure->json('pseudonym_id')))->toBe(64)
        ->and((string) $erasure->json('redacted_label'))->toStartWith('Redacted-');

    $redactedCustomer = DB::connection('pgsql_super_admin')->table('customers')->where('id', $customerId)->first();
    expect($redactedCustomer->name)->toStartWith('Redacted-')
        ->and($redactedCustomer->contact_email)->toBeNull()
        ->and($redactedCustomer->phone_number)->toBeNull()
        ->and(trim((string) $redactedCustomer->pseudonym_id))->toBe($erasure->json('pseudonym_id'));

    // Verify encrypted tax vault round-trip decryption
    $vaultRow = DB::connection('pgsql_super_admin')
        ->table('tax_compliance_vault')
        ->where('entity_id', $customerId)
        ->first();
    expect($vaultRow)->not->toBeNull();

    $decrypted = app(PiiPseudonymizationService::class)->decryptTaxPayload($vaultRow->encrypted_tax_payload);
    expect($decrypted['nik'])->toBe('3171012345678901')
        ->and($decrypted['npwp'])->toBe('09.254.294.3-407.000');

    // Verify immutable activity_log metadata was redacted while event_type/actor_id stayed intact
    $logRow = DB::connection('pgsql_super_admin')->table('activity_logs')->where('target_id', $customerId)->where('event_type', 'CUSTOMER_CREATED')->first();
    $meta = json_decode((string) $logRow->audit_metadata, true);
    expect($meta['pii_redacted'] ?? false)->toBeTrue();

    // 3. Upsert RoPA record & check overview never exposes raw encrypted_tax_payload
    $this->withHeaders($ctx['headers'])
        ->postJson('/api/workspace/compliance/pdp/ropa', [
            'activity_code' => 'ROPA-FIN-TAX',
            'activity_name' => 'Tax Invoice Retention',
            'purpose' => 'Comply with UU KUP 10-year tax retention',
            'legal_basis' => 'UU_KUP_10_YEAR_TAX_RETENTION',
            'processing_classification' => 'PSEUDONYMIZATION',
            'data_categories' => ['npwp', 'nik'],
            'retention_policy' => '10 years',
        ])
        ->assertCreated();

    $overview = $this->withHeaders($ctx['headers'])
        ->getJson('/api/workspace/compliance/pdp/overview')
        ->assertOk();

    expect($overview->json('tax_vault_summary.total_records'))->toBe(1)
        ->and($overview->json('tax_vault_summary.entries.0'))->not->toHaveKey('encrypted_tax_payload')
        ->and($overview->json('ropa_records.0.activity_code'))->toBe('ROPA-FIN-TAX');
});

it('triggers Gate 2 escalation fatigue alert, automates subscription lifecycle transitions, and reconciles partial-failure Xendit payouts', function (): void {
    $ctx = seedTenantAdminForPdp('pdp-beta', 'admin@pdp-beta.test');

    // 1. Gate 2 Escalation Volume Guard (>15 escalations/day for 3 consecutive business days: Mon-Wed)
    $refWed = CarbonImmutable::parse('2026-12-02 12:00:00');
    foreach (['2026-11-30', '2026-12-01', '2026-12-02'] as $day) {
        for ($i = 0; $i < 16; $i++) {
            DB::connection('pgsql_super_admin')->table('approval_items')->insert([
                'id' => RlsAndSodTestHarness::uuid7(),
                'tenant_id' => $ctx['tenant_id'],
                'branch_id' => $ctx['branch_id'],
                'subject_type' => 'PO',
                'subject_id' => RlsAndSodTestHarness::uuid7(),
                'maker_user_id' => $ctx['user_id'],
                'amount' => '1500000.0000',
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'sla_due_at' => "{$day} 17:00:00",
                'created_at' => "{$day} 10:00:00",
                'updated_at' => "{$day} 10:00:00",
            ]);
        }
    }

    $fatigue = app(TenantSessionService::class)->runAsTenant(
        $ctx['tenant_id'],
        static fn (): array => app(EscalationFatigueService::class)->evaluate($ctx['tenant_id'], $refWed),
    );
    expect($fatigue['triggered'])->toBeTrue()
        ->and($fatigue['recommendation'])->toContain('15 items/day');

    // 2. Automated Subscription Lifecycle Command (Expired TRIAL -> SUSPENDED & Long-Suspended Paid -> HARD_SUSPENDED)
    $expiredTrialId = RlsAndSodTestHarness::uuid7();
    $oldPaidSuspendedId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        [
            'id' => $expiredTrialId,
            'legal_name' => 'PT Trial Expired',
            'display_name' => 'Trial Expired',
            'slug' => 'trial-expired',
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'subscription_tier' => 'TRIAL',
            'status' => 'TRIAL',
            'trial_ends_at' => now()->subDays(2),
            'suspended_at' => null,
        ],
        [
            'id' => $oldPaidSuspendedId,
            'legal_name' => 'PT Paid Old Suspended',
            'display_name' => 'Paid Old',
            'slug' => 'paid-old-suspended',
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'subscription_tier' => 'BUSINESS',
            'status' => 'SUSPENDED_READ_ONLY',
            'trial_ends_at' => null,
            'suspended_at' => now()->subDays(65),
        ],
    ]);

    Artisan::call('japra:subscriptions:process-lifecycle');

    $trialAfter = DB::connection('pgsql_super_admin')->table('tenants')->where('id', $expiredTrialId)->first();
    $paidAfter = DB::connection('pgsql_super_admin')->table('tenants')->where('id', $oldPaidSuspendedId)->first();

    expect($trialAfter->status)->toBe('SUSPENDED_READ_ONLY')
        ->and($paidAfter->status)->toBe('HARD_SUSPENDED')
        ->and((string) $paidAfter->cold_storage_archive_ref)->toStartWith('s3://japra-kup-cold-archive/');

    // 3. Xendit XenPayouts Partial-Failure Webhook Reconciliation
    $batchId = RlsAndSodTestHarness::uuid7();
    $itemOkId = RlsAndSodTestHarness::uuid7();
    $itemFailId = RlsAndSodTestHarness::uuid7();

    DB::connection('pgsql_super_admin')->table('payout_batches')->insert([
        'id' => $batchId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'batch_reference' => 'PAYOUT-S6-001',
        'source_type' => 'PAYROLL',
        'total_recipients' => 2,
        'total_amount' => '10000000.0000',
        'status' => 'PROCESSING',
        'authorized_by_user_id' => $ctx['user_id'],
    ]);

    DB::connection('pgsql_super_admin')->table('payout_batch_items')->insert([
        [
            'id' => $itemOkId,
            'payout_batch_id' => $batchId,
            'tenant_id' => $ctx['tenant_id'],
            'recipient_reference_id' => RlsAndSodTestHarness::uuid7(),
            'bank_code' => 'BCA',
            'account_number' => '1234567890',
            'account_holder_name' => 'Recipient A',
            'amount' => '5000000.0000',
            'xendit_disbursement_id' => 'disb-ok-1',
            'status' => 'QUEUED',
        ],
        [
            'id' => $itemFailId,
            'payout_batch_id' => $batchId,
            'tenant_id' => $ctx['tenant_id'],
            'recipient_reference_id' => RlsAndSodTestHarness::uuid7(),
            'bank_code' => 'MANDIRI',
            'account_number' => '9999999999',
            'account_holder_name' => 'Recipient B',
            'amount' => '5000000.0000',
            'xendit_disbursement_id' => 'disb-fail-2',
            'status' => 'QUEUED',
        ],
    ]);

    $ev1 = RlsAndSodTestHarness::uuid7();
    $ev2 = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('payment_webhook_events')->insert([
        [
            'id' => $ev1,
            'provider' => 'XENDIT',
            'event_id' => 'evt-disb-1',
            'event_type' => 'DISBURSEMENT',
            'payload' => json_encode(['id' => 'disb-ok-1', 'external_id' => $itemOkId, 'status' => 'COMPLETED']),
            'status' => 'RECEIVED',
        ],
        [
            'id' => $ev2,
            'provider' => 'XENDIT',
            'event_id' => 'evt-disb-2',
            'event_type' => 'DISBURSEMENT',
            'payload' => json_encode(['id' => 'disb-fail-2', 'external_id' => $itemFailId, 'status' => 'FAILED', 'failure_code' => 'INVALID_DESTINATION']),
            'status' => 'RECEIVED',
        ],
    ]);

    app()->call([new ProcessXenditWebhookJob($ev1), 'handle']);
    app()->call([new ProcessXenditWebhookJob($ev2), 'handle']);

    $batchAfter = DB::connection('pgsql_super_admin')->table('payout_batches')->where('id', $batchId)->first();
    $failedItemAfter = DB::connection('pgsql_super_admin')->table('payout_batch_items')->where('id', $itemFailId)->first();

    expect($batchAfter->status)->toBe('PARTIAL_FAILURE')
        ->and($failedItemAfter->status)->toBe('FAILED')
        ->and($failedItemAfter->failure_code)->toBe('INVALID_DESTINATION');
});
