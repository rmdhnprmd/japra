<?php

declare(strict_types=1);

use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Jobs\Payment\ProcessXenditWebhookJob;
use App\Jobs\Pos\ProcessPosSyncBatchJob;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosSyncInbox;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantNotification;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Auth\TenantSessionService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function sub2a_bootstrapTenant(mixed $test, string $tag): array
{
    $run = bin2hex(random_bytes(4));
    $adminEmail = "ta-{$tag}-{$run}@japra-test.id";

    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => "TA {$tag}",
            'email' => $adminEmail,
            'password' => 'StrongPass#2026',
            'company_name' => "PT {$tag} {$run}",
        ]);
    $signup->assertCreated();

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => "PT {$tag} {$run}",
            'display_name' => "PT {$tag} {$run}",
            'slug' => strtolower("sub2a-{$tag}-".substr($tenantId, 0, 6)),
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertOk();

    $buId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])
        ->assertOk()
        ->json('business_unit.id');

    $branchId = (string) $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Utama',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])
        ->assertOk()
        ->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'CRM'],
            'active_roles' => ['BRANCH_MANAGER', 'PURCHASING', 'CASHIER', 'WAREHOUSE_STAFF'],
        ])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertOk();

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertOk();

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update(['subscription_tier' => 'BUSINESS', 'status' => 'ACTIVE']);

    return [
        'tenant_id' => $tenantId,
        'ta_id' => $taUserId,
        'ta_email' => $adminEmail,
        'bu_id' => $buId,
        'branch_id' => $branchId,
    ];
}

function sub2a_createUser(string $tenantId, string $branchId, string $roleCode, string $email, string $name): User
{
    return app(TenantSessionService::class)->runAsTenant($tenantId, static function () use ($tenantId, $branchId, $roleCode, $email, $name): User {
        $role = Role::query()->where('tenant_id', $tenantId)->where('code', $roleCode)->firstOrFail();
        $user = User::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'full_name' => $name,
            'email' => $email,
            'password_hash' => Hash::make('StrongPass#2026'),
            'status' => 'ACTIVE',
            'is_sample_data' => false,
        ]);
        $user->roles()->attach($role->id, ['tenant_id' => $tenantId]);

        return $user;
    });
}

function sub2a_createPlatformOperator(string $role, string $email): array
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

it('enforces multi-tenant and user/device isolation on Reverb private channel authorization (L2-INF-01)', function (): void {
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'test-reverb-key',
        'broadcasting.connections.reverb.secret' => 'test-reverb-secret',
        'broadcasting.connections.reverb.app_id' => 'test-reverb-app',
    ]);
    Broadcast::forgetDrivers();
    require base_path('routes/channels.php');

    $ctxA = sub2a_bootstrapTenant($this, 'wsA');
    $run = bin2hex(random_bytes(3));
    $cashierA = sub2a_createUser($ctxA['tenant_id'], $ctxA['branch_id'], 'CASHIER', "cashier-{$run}@japra-test.id", 'Cashier A');

    $deviceAId = Uuid::v7()->toRfc4122();
    app(TenantSessionService::class)->runAsTenant($ctxA['tenant_id'], static function () use ($ctxA, $deviceAId): void {
        PosDevice::create([
            'id' => $deviceAId,
            'tenant_id' => $ctxA['tenant_id'],
            'branch_id' => $ctxA['branch_id'],
            'device_name' => 'Register 01',
            'device_fingerprint' => hash('sha256', 'register-01'),
            'device_public_key' => 'test-public-key',
            'public_key_thumbprint' => hash('sha256', 'test-public-key'),
            'token_expires_at' => now()->addDays(7),
            'eoek_hash' => Hash::make('ABCD1234EFGH5678'),
            'eoek_last4' => '5678',
            'status' => 'ACTIVE',
            'eoek_version' => 1,
        ]);
    });

    // TA A can authorize own user channel and approvals channel
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => "private-tenant.{$ctxA['tenant_id']}.user.{$ctxA['ta_id']}",
        ])
        ->assertOk()
        ->assertJsonStructure(['auth']);

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => "private-tenant.{$ctxA['tenant_id']}.approvals",
        ])
        ->assertOk();

    // TA A CANNOT subscribe to Cashier A's personal user channel or another tenant's channel
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => "private-tenant.{$ctxA['tenant_id']}.user.{$cashierA->id}",
        ])
        ->assertForbidden();

    $otherTenant = Uuid::v7()->toRfc4122();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => "private-tenant.{$otherTenant}.approvals",
        ])
        ->assertForbidden();

    // Switch session to Cashier A (no approval permission): approvals channel forbidden, POS device channel allowed
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout', []);
    $this->flushSession();
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $cashierA->email,
            'password' => 'StrongPass#2026',
        ])
        ->assertOk();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/broadcasting/auth', [
            'socket_id' => '1234.5678',
            'channel_name' => "private-tenant.{$ctxA['tenant_id']}.approvals",
        ])
        ->assertForbidden();

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $deviceAId,
    ])->postJson('https://app.japra.com/broadcasting/auth', [
        'socket_id' => '1234.5678',
        'channel_name' => "private-tenant.{$ctxA['tenant_id']}.pos-device.{$deviceAId}",
    ])->assertOk();

    // Mismatched X-POS-Device-Id header is rejected
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => Uuid::v7()->toRfc4122(),
    ])->postJson('https://app.japra.com/broadcasting/auth', [
        'socket_id' => '1234.5678',
        'channel_name' => "private-tenant.{$ctxA['tenant_id']}.pos-device.{$deviceAId}",
    ])->assertForbidden();
});

it('processes SLA warning without duplicate spam and auto-escalates breached Tier 1 approvals with AUTO_SLA_ESCALATION audit & SoD (L2-APR-01)', function (): void {
    $ctx = sub2a_bootstrapTenant($this, 'sla');
    $run = bin2hex(random_bytes(3));
    $purchaser = sub2a_createUser($ctx['tenant_id'], $ctx['branch_id'], 'PURCHASING', "pur-{$run}@japra-test.id", 'Purchaser');
    $bm = sub2a_createUser($ctx['tenant_id'], $ctx['branch_id'], 'BRANCH_MANAGER', "bm-{$run}@japra-test.id", 'BM JKT');

    Event::fake([ApprovalItemUpdatedEvent::class]);

    /** @var ApprovalItem $item */
    $item = app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx, $purchaser): ApprovalItem {
        $tenant = Tenant::query()->findOrFail($ctx['tenant_id']);
        $branch = Branch::query()->where('tenant_id', $ctx['tenant_id'])->findOrFail($ctx['branch_id']);
        $workflow = app(ApprovalWorkflowService::class);

        $res = $workflow->submit($tenant, $purchaser, $branch, [
            'subject_type' => 'PO',
            'subject_id' => Uuid::v7()->toRfc4122(),
            'subject_reference' => 'PO-SLA-001',
            'subject_summary' => 'Pending PO for SLA test',
            'amount' => 3000000.0,
        ]);
        expect($res['ok'])->toBeTrue();

        return $res['item'];
    });

    expect((int) $item->tier_level)->toBe(1)
        ->and($item->sla_warning_at)->not->toBeNull()
        ->and($item->sla_breach_at)->not->toBeNull();

    // 1. Move sla_warning_at into the past (while sla_breach_at stays in future)
    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($item): void {
        ApprovalItem::query()->where('id', $item->id)->update([
            'sla_warning_at' => now()->subMinutes(10),
            'sla_breach_at' => now()->addHours(2),
            'sla_due_at' => now()->addHours(2),
        ]);
    });

    Artisan::call('japra:approvals:process-sla', ['--tenant' => $ctx['tenant_id']]);

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($item, $bm, $purchaser): void {
        $item->refresh();
        expect($item->sla_warning_sent_at)->not->toBeNull()
            ->and((int) $item->tier_level)->toBe(1)
            ->and($item->status)->toBe('PENDING');

        $bmWarnings = TenantNotification::query()
            ->where('user_id', $bm->id)
            ->where('target_id', $item->id)
            ->whereRaw("metadata->>'kind' = 'sla_warning'")
            ->count();
        $makerWarnings = TenantNotification::query()
            ->where('user_id', $purchaser->id)
            ->where('target_id', $item->id)
            ->count();

        expect($bmWarnings)->toBe(1)
            ->and($makerWarnings)->toBe(0); // SoD: maker is not sent approver warning
    });

    // Running again immediately must NOT send duplicate warning notifications
    Artisan::call('japra:approvals:process-sla', ['--tenant' => $ctx['tenant_id']]);

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($item, $bm): void {
        $bmWarnings = TenantNotification::query()
            ->where('user_id', $bm->id)
            ->where('target_id', $item->id)
            ->whereRaw("metadata->>'kind' = 'sla_warning'")
            ->count();
        expect($bmWarnings)->toBe(1);
    });

    // 2. Move sla_breach_at into the past -> auto-escalate to Tier 2 + log AUTO_SLA_ESCALATION
    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($item): void {
        ApprovalItem::query()->where('id', $item->id)->update([
            'sla_breach_at' => now()->subMinutes(5),
            'sla_due_at' => now()->subMinutes(5),
        ]);
    });

    Artisan::call('japra:approvals:process-sla', ['--tenant' => $ctx['tenant_id']]);

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx, $item): void {
        $item->refresh();
        expect((int) $item->tier_level)->toBe(2)
            ->and($item->status)->toBe('ESCALATED')
            ->and($item->rule_code)->toBe('AUTO_SLA_ESCALATION')
            ->and($item->sla_breached_at)->not->toBeNull();

        $auditCount = DB::table('activity_logs')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('target_id', $item->id)
            ->where('event_type', 'AUTO_SLA_ESCALATION')
            ->count();
        expect($auditCount)->toBe(1);

        $taNotifs = TenantNotification::query()
            ->where('user_id', $ctx['ta_id'])
            ->where('target_id', $item->id)
            ->count();
        expect($taNotifs)->toBe(1);
    });

    Event::assertDispatched(ApprovalItemUpdatedEvent::class);
});

it('handles dead-letter failures safely in ProcessXenditWebhookJob and ProcessPosSyncBatchJob and runs JISDOR + expiry commands (L2-INF-02)', function (): void {
    $ctx = sub2a_bootstrapTenant($this, 'jobs');

    // 1. ProcessXenditWebhookJob::failed() sanitizes secrets & updates payment_webhook_events
    $webhookId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_write')->table('payment_webhook_events')->insert([
        'id' => $webhookId,
        'provider' => 'XENDIT',
        'event_id' => 'evt-fail-1',
        'event_type' => 'QRIS_PAID',
        'resolved_tenant_id' => $ctx['tenant_id'],
        'payload' => json_encode(['id' => 'qr_1']),
        'status' => 'RECEIVED',
    ]);

    $xenditJob = new ProcessXenditWebhookJob($webhookId);
    $xenditJob->failed(new RuntimeException('Upstream error with Bearer super_secret_token for admin@test.id'));

    $webhookRow = DB::connection('pgsql_write')->table('payment_webhook_events')->where('id', $webhookId)->first();
    expect($webhookRow->status)->toBe('FAILED')
        ->and($webhookRow->failure_reason)->toContain('[REDACTED]')
        ->and($webhookRow->failure_reason)->not->toContain('super_secret_token')
        ->and($webhookRow->failure_reason)->not->toContain('admin@test.id');

    // 2. ProcessPosSyncBatchJob::failed() marks pos_sync_inbox FAILED under RLS
    $inboxId = Uuid::v7()->toRfc4122();
    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx, $inboxId): void {
        $deviceId = Uuid::v7()->toRfc4122();
        PosDevice::create([
            'id' => $deviceId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'device_name' => 'Reg Fail Test',
            'device_fingerprint' => hash('sha256', 'reg-fail-test'),
            'device_public_key' => 'test-public-key-2',
            'public_key_thumbprint' => hash('sha256', 'test-public-key-2'),
            'token_expires_at' => now()->addDays(7),
            'eoek_hash' => Hash::make('ABCD1234EFGH5678'),
            'eoek_last4' => '5678',
            'status' => 'ACTIVE',
            'eoek_version' => 1,
        ]);

        PosSyncInbox::create([
            'id' => $inboxId,
            'tenant_id' => $ctx['tenant_id'],
            'branch_id' => $ctx['branch_id'],
            'device_id' => $deviceId,
            'batch_idempotency_key' => Uuid::v7()->toRfc4122(),
            'status' => 'PROCESSING',
            'payload' => ['orders' => []],
        ]);
    });

    $posJob = new ProcessPosSyncBatchJob($ctx['tenant_id'], $inboxId);
    $posJob->failed(new RuntimeException('Deadlock detected token=xyz123'));

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($inboxId): void {
        $inbox = PosSyncInbox::query()->findOrFail($inboxId);
        expect($inbox->status)->toBe('FAILED')
            ->and((string) $inbox->failed_reason)->toContain('[REDACTED]')
            ->and((string) $inbox->failed_reason)->not->toContain('xyz123');
    });

    // 3. Scheduled JISDOR sync updates active USD tenants under RLS
    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx): void {
        DB::table('tenant_currencies')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'currency_code' => 'USD',
            'name' => 'US Dollar',
            'symbol' => '$',
            'decimal_places' => 2,
            'is_base' => false,
            'is_active' => true,
        ]);
    });

    $xml = '<?xml version="1.0" encoding="utf-8"?><DataSet><diffgr:diffgram xmlns:diffgr="urn:schemas-microsoft-com:xml-diffgram-v1"><NewDataSet><Table><beli_subkursasing>16250.00</beli_subkursasing><tgl_subkursasing>2026-12-15T00:00:00+07:00</tgl_subkursasing></Table></NewDataSet></diffgr:diffgram></DataSet>';
    Http::fake(['*' => Http::response($xml, 200)]);

    Artisan::call('japra:finance:sync-jisdor', ['--tenant' => $ctx['tenant_id']]);

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx): void {
        $rateRow = DB::table('exchange_rates')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('from_currency', 'USD')
            ->where('source', 'BI_JISDOR')
            ->first();
        expect($rateRow)->not->toBeNull()
            ->and((float) $rateRow->rate)->toBe(16250.0);
    });

    // 4. Operational expiry command expires deputy assignments
    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx): void {
        $deputyUser = sub2a_createUser($ctx['tenant_id'], $ctx['branch_id'], 'BRANCH_MANAGER', 'dep-exp@japra-test.id', 'Dep Exp');
        DB::table('deputy_assignments')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $ctx['tenant_id'],
            'delegator_admin_id' => $ctx['ta_id'],
            'deputy_user_id' => $deputyUser->id,
            'starts_at' => now()->subDays(5),
            'ends_at' => now()->subMinute(),
            'status' => 'ACTIVE',
        ]);
    });

    Artisan::call('japra:maintenance:run-expiry');

    app(TenantSessionService::class)->runAsTenant($ctx['tenant_id'], static function () use ($ctx): void {
        $expiredCount = DB::table('deputy_assignments')
            ->where('tenant_id', $ctx['tenant_id'])
            ->where('status', 'EXPIRED')
            ->count();
        expect($expiredCount)->toBe(1);
    });
});

it('provides RBAC-enforced Platform Queue Ops & idempotent failed-job / webhook replay console (L2-INF-03)', function (): void {
    Queue::fake();

    [$superAdminId, $superHeaders] = sub2a_createPlatformOperator('SUPER_ADMIN', 'super-qops@japra.com');
    [$opsId, $opsHeaders] = sub2a_createPlatformOperator('OPS_BILLING', 'ops-qops@japra.com');
    [$supportId, $supportHeaders] = sub2a_createPlatformOperator('PLATFORM_SUPPORT', 'sup-qops@japra.com');
    [$editorId, $editorHeaders] = sub2a_createPlatformOperator('CONTENT_EDITOR', 'ed-qops@japra.com');

    $failedJobUuid = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('failed_jobs')->insert([
        'uuid' => $failedJobUuid,
        'connection' => 'database',
        'queue' => 'webhooks',
        'payload' => json_encode(['displayName' => ProcessXenditWebhookJob::class, 'data' => ['commandName' => ProcessXenditWebhookJob::class]]),
        'exception' => "RuntimeException: Transient failure for secret=abc123\n#0 stacktrace",
        'failed_at' => now(),
    ]);

    $failedPaymentId = Uuid::v7()->toRfc4122();
    $processedPaymentId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('payment_webhook_events')->insert([
        [
            'id' => $failedPaymentId,
            'provider' => 'XENDIT',
            'event_id' => 'evt-replay-fail',
            'event_type' => 'QRIS_PAID',
            'payload' => json_encode(['id' => 'qr_fail']),
            'status' => 'FAILED',
            'failure_reason' => 'Timeout',
            'processed_at' => now(),
        ],
        [
            'id' => $processedPaymentId,
            'provider' => 'XENDIT',
            'event_id' => 'evt-replay-done',
            'event_type' => 'QRIS_PAID',
            'payload' => json_encode(['id' => 'qr_done']),
            'status' => 'PROCESSED',
            'failure_reason' => null,
            'processed_at' => now(),
        ],
    ]);

    $failedChannelId = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('channel_webhook_events')->insert([
        'id' => $failedChannelId,
        'provider' => 'SHOPEE',
        'event_id' => 'ch-replay-fail',
        'external_shop_id' => 'shop-123',
        'payload' => json_encode(['code' => 3]),
        'status' => 'FAILED',
        'failure_reason' => 'Network reset',
        'processed_at' => now(),
    ]);

    // RBAC checks
    $this->withHeaders($editorHeaders)
        ->getJson('https://admin.japra.com/api/platform/system/queue')
        ->assertForbidden();

    $this->withHeaders($supportHeaders)
        ->getJson('https://admin.japra.com/api/platform/system/queue')
        ->assertOk()
        ->assertJsonPath('summary.failed_jobs_count', 1)
        ->assertJsonPath('summary.failed_payment_webhooks_count', 1)
        ->assertJsonPath('summary.failed_channel_webhooks_count', 1)
        ->assertJsonPath('summary.dead_letter_alert', true);

    $this->withHeaders($supportHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/webhooks/replay', [
            'kind' => 'PAYMENT',
            'ids' => [$failedPaymentId],
        ])
        ->assertForbidden();

    $this->withHeaders($opsHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/failed-jobs/forget', [
            'uuids' => [$failedJobUuid],
        ])
        ->assertForbidden();

    // OPS_BILLING idempotently replays payment & channel webhooks (PROCESSED skipped)
    $this->withHeaders($opsHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/webhooks/replay', [
            'kind' => 'PAYMENT',
            'ids' => [$failedPaymentId, $processedPaymentId],
        ])
        ->assertOk()
        ->assertJsonPath('replayed_count', 1)
        ->assertJsonPath('skipped_processed_count', 1);

    $this->withHeaders($opsHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/webhooks/replay', [
            'kind' => 'CHANNEL',
            'ids' => [$failedChannelId],
        ])
        ->assertOk()
        ->assertJsonPath('replayed_count', 1);

    Queue::assertPushed(ProcessXenditWebhookJob::class, 1);
    Queue::assertPushed(ProcessChannelWebhookJob::class, 1);

    // OPS_BILLING retries failed job idempotently (second call skips missing UUID)
    $this->withHeaders($opsHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/failed-jobs/retry', [
            'uuids' => [$failedJobUuid],
        ])
        ->assertOk()
        ->assertJsonPath('retried_count', 1)
        ->assertJsonPath('skipped_missing_count', 0);

    $this->withHeaders($opsHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/failed-jobs/retry', [
            'uuids' => [$failedJobUuid],
        ])
        ->assertOk()
        ->assertJsonPath('retried_count', 0)
        ->assertJsonPath('skipped_missing_count', 1);

    // SUPER_ADMIN forgets another failed job and verifies audit trail
    $forgetJobUuid = Uuid::v7()->toRfc4122();
    DB::connection('pgsql_super_admin')->table('failed_jobs')->insert([
        'uuid' => $forgetJobUuid,
        'connection' => 'database',
        'queue' => 'webhooks',
        'payload' => json_encode(['displayName' => ProcessXenditWebhookJob::class]),
        'exception' => 'RuntimeException: Disposable failure',
        'failed_at' => now(),
    ]);

    $this->withHeaders($superHeaders)
        ->postJson('https://admin.japra.com/api/platform/system/queue/failed-jobs/forget', [
            'uuids' => [$forgetJobUuid],
        ])
        ->assertOk()
        ->assertJsonPath('deleted_count', 1);

    $auditActions = DB::connection('pgsql_super_admin')
        ->table('platform_audit_logs')
        ->pluck('action')
        ->all();

    expect($auditActions)->toContain('PLATFORM_WEBHOOKS_REPLAYED', 'PLATFORM_FAILED_JOBS_RETRIED', 'PLATFORM_FAILED_JOBS_FORGOTTEN');
});
