<?php

declare(strict_types=1);

use App\Actions\Hr\DisbursePayrollBatchAction;
use App\Mail\PayslipMail;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\TenantSessionService;
use App\Services\Auth\TotpService;
use App\Services\Hr\PayoutIdempotencyKey;
use App\Services\Pdf\PdfEncryptionHelper;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

/**
 * @return array<string, string>
 */
function bootstrapSubBatch4BWorkspace(object $test, string $prefix = 's4b'): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'Owner Direktur '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT Japra Maju '.$prefix,
        ])->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT Japra Maju '.$prefix,
            'display_name' => 'Japra Retail '.$prefix,
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Main Unit',
            'unit_type' => 'RETAIL',
        ])->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ])->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS'],
            'active_roles' => ['BRANCH_MANAGER', 'HR_PAYROLL', 'ACCOUNTANT', 'CASHIER'],
        ])->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    DB::connection('pgsql_super_admin')->table('tenants')
        ->where('id', $tenantId)
        ->update([
            'status' => 'ACTIVE',
            'subscription_tier' => 'BUSINESS',
            'auditor_email' => 'auditor@external.test',
            'auditor_email_status' => 'VERIFIED',
        ]);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();
    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update(['is_mfa_enabled' => true, 'mfa_secret' => $taMfaSecret]);

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->getJson('https://app.japra.com/api/workspace/roles')
        ->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode) use ($test, $branchId, $roleIdsByCode): string {
        $res = $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/workspace/members', [
                'full_name' => $name,
                'credential_method' => 'EMAIL',
                'email' => $email,
                'branch_id' => $branchId,
                'role_ids' => [$roleIdsByCode[$roleCode]],
                'password' => 'StrongPass#2026',
            ])->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $hrEmail = "{$prefix}.hr@example.test";
    $accEmail = "{$prefix}.acc@example.test";
    $cashierEmail = "{$prefix}.cashier@example.test";

    $hrUserId = $createMember('HR Officer', $hrEmail, 'HR_PAYROLL');
    $accUserId = $createMember('Accountant Officer', $accEmail, 'ACCOUNTANT');
    $cashierUserId = $createMember('Kasir Satu', $cashierEmail, 'CASHIER');

    // Grant hr.view to Cashier for self-payslip download check
    $hrViewPermId = (string) DB::connection('pgsql_super_admin')->table('permissions')
        ->where('code', 'hr.view')->value('id');
    if ($hrViewPermId !== '') {
        DB::connection('pgsql_super_admin')->table('role_permission')->insertOrIgnore([
            'role_id' => $roleIdsByCode['CASHIER'],
            'permission_id' => $hrViewPermId,
        ]);
    }

    // Create Cash/Bank Account + Approve opening balance via TA
    login4B($test, $accEmail);
    $bankRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/cash-bank/accounts', [
            'branch_id' => $branchId,
            'name' => 'BCA Operasional Payroll',
            'account_type' => 'BANK',
            'opening_balance' => 500000000,
        ])->assertStatus(201);
    $bankAccountId = (string) $bankRes->json('data.id');
    $bankObApprovalId = (string) $bankRes->json('opening_balance_approval_item_id');

    login4B($test, $taEmail, $taMfaSecret);
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$bankObApprovalId}/approve", [
            'version' => 1,
            'decision_notes' => 'Approve opening balance',
        ])->assertStatus(200);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'bank_account_id' => $bankAccountId,
        'ta_user_id' => $taUserId,
        'ta_email' => $taEmail,
        'ta_mfa_secret' => $taMfaSecret,
        'hr_user_id' => $hrUserId,
        'hr_email' => $hrEmail,
        'acc_user_id' => $accUserId,
        'acc_email' => $accEmail,
        'cashier_user_id' => $cashierUserId,
        'cashier_email' => $cashierEmail,
    ];
}

function login4B(object $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/logout');

    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ])->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])->assertStatus(200);
    }
}

it('executes live Xendit Disbursements HTTP client, deterministic idempotency keys, webhook failure GL reversal, replay protection, selective retry, and production fail-fast', function (): void {
    $env = bootstrapSubBatch4BWorkspace($this, 's4bx');

    login4B($this, $env['hr_email']);
    $emp1Res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/hr/staff', [
        'branch_id' => $env['branch_id'],
        'user_id' => $env['cashier_user_id'],
        'full_name' => 'Budi Santoso',
        'contact_email' => 'budi@japra.test',
        'phone_number' => '081234567890',
        'bank_code' => 'BCA',
        'bank_account_number' => '1234567890',
        'bank_account_holder' => 'Budi Santoso',
        'monthly_base_salary' => 6000000,
    ])->assertStatus(201);
    $emp1Id = (string) $emp1Res->json('data.id');

    $emp2Res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/hr/staff', [
        'branch_id' => $env['branch_id'],
        'full_name' => 'Siti Aminah',
        'contact_email' => 'siti@japra.test',
        'phone_number' => '081299998888',
        'bank_code' => 'MANDIRI',
        'bank_account_number' => '9876543210',
        'bank_account_holder' => 'Siti Aminah',
        'monthly_base_salary' => 5000000,
    ])->assertStatus(201);
    $emp2Id = (string) $emp2Res->json('data.id');

    $runRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-12',
            'entries' => [
                ['employee_id' => $emp1Id, 'pph21_mode' => 'GROSS'],
                ['employee_id' => $emp2Id, 'pph21_mode' => 'GROSS'],
            ],
        ])->assertStatus(201);
    $batchId = (string) $runRes->json('data.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/submit")
        ->assertStatus(200);

    login4B($this, $env['acc_email']);
    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/verify")
        ->assertStatus(200);
    $approvalId = (string) $verifyRes->json('approval_item_id');

    login4B($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$approvalId}/approve", ['version' => 1])
        ->assertStatus(200);

    // Production fail-fast check BEFORE fake credentials (inside tenant RLS session)
    $originalEnv = app()->environment();
    app()->detectEnvironment(static fn (): string => 'production');
    config(['services.xendit.secret_key' => '', 'services.xendit.callback_token' => '']);
    try {
        app(TenantSessionService::class)->runAsTenant($env['tenant_id'], function () use ($batchId, $env): void {
            $batchModel = PayrollBatch::query()->findOrFail($batchId);
            $actorModel = User::query()->findOrFail($env['acc_user_id']);
            $tenantModel = Tenant::findOrFail($env['tenant_id']);
            expect(fn () => app(DisbursePayrollBatchAction::class)->execute($tenantModel, $actorModel, $batchModel, [
                'cash_bank_account_id' => $env['bank_account_id'],
                'payment_channel' => 'XENPAYOUTS',
            ]))->toThrow(RuntimeException::class, 'XENDIT_SECRET_KEY');
        });
    } finally {
        app()->detectEnvironment(static fn (): string => $originalEnv);
    }

    // Configure live Xendit test keys + Http::fake returning synchronous PENDING for emp1 & 400 FAILED for emp2
    config([
        'services.xendit.secret_key' => 'xnd_test_live_secret',
        'services.xendit.callback_token' => 'test_xendit_callback_token',
    ]);

    $capturedIdempotencyKeys = [];
    $xenditPhase = 'initial';
    Http::fake([
        'https://api.xendit.co/disbursements' => static function (HttpClientRequest $req) use (&$capturedIdempotencyKeys, &$xenditPhase) {
            $body = $req->data();
            $accNo = (string) ($body['account_number'] ?? '');
            $idem = $req->header('X-IDEMPOTENCY-KEY')[0] ?? '';
            $capturedIdempotencyKeys["{$xenditPhase}:{$accNo}"] = $idem;

            if ($xenditPhase === 'retry') {
                return Http::response([
                    'id' => 'disb_retry_'.substr(md5((string) ($body['external_id'] ?? '')), 0, 8),
                    'external_id' => $body['external_id'] ?? '',
                    'status' => 'COMPLETED',
                    'amount' => $body['amount'] ?? 0,
                ], 200);
            }

            if ($accNo === '9876543210') {
                return Http::response([
                    'error_code' => 'INVALID_DESTINATION_ACCOUNT',
                    'message' => 'Destination Mandiri account not found.',
                ], 400);
            }

            return Http::response([
                'id' => 'disb_live_pending_001',
                'external_id' => $body['external_id'] ?? '',
                'status' => 'PENDING',
                'amount' => $body['amount'] ?? 0,
            ], 200);
        },
    ]);

    login4B($this, $env['acc_email']);
    $disbRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/disburse", [
            'cash_bank_account_id' => $env['bank_account_id'],
            'payment_channel' => 'XENPAYOUTS',
        ]);

    $disbRes->assertStatus(200)
        ->assertJsonPath('data.status', 'PARTIALLY_FAILED_DISBURSEMENT')
        ->assertJsonPath('data.payout_batch.channel', 'XENPAYOUTS')
        ->assertJsonPath('data.payout_batch.status', 'PARTIAL_FAILURE');

    $payoutItems = collect($disbRes->json('data.payout_batch.items'));
    $pendingItem = $payoutItems->firstWhere('account_number', '1234567890');
    $failedItem = $payoutItems->firstWhere('account_number', '9876543210');

    expect($pendingItem['transfer_status'])->toBe('PENDING')
        ->and($pendingItem['xendit_disbursement_id'])->toBe('disb_live_pending_001')
        ->and($pendingItem['external_reference'])->toBe('disb_live_pending_001')
        ->and($failedItem['transfer_status'])->toBe('FAILED')
        ->and($failedItem['failure_code'])->toBe('INVALID_DESTINATION_ACCOUNT')
        ->and($failedItem['failure_reason'])->toBe('Destination Mandiri account not found.');

    $batchItem1 = collect($disbRes->json('data.items'))->firstWhere('employee_id', $emp1Id);
    expect($capturedIdempotencyKeys['initial:1234567890'])->toBe(
        PayoutIdempotencyKey::forItem($batchId, (string) $batchItem1['id'], 0)
    );

    // Bank balance after emp2 sync reversal should equal 500,000,000 - emp1 net
    $bankMid = (float) DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $env['bank_account_id'])->value('balance');
    expect($bankMid)->toBe(500000000.0 - (float) $pendingItem['amount']);

    // Webhook invalid token rejected (401)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'wrong_token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit/disbursements', [
        'id' => 'disb_live_pending_001',
        'external_id' => $pendingItem['id'],
        'status' => 'FAILED',
    ])->assertStatus(401);

    // Webhook authentic callback updates emp1 from PENDING -> FAILED & triggers GL reversal!
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'test_xendit_callback_token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit/disbursements', [
        'id' => 'disb_live_pending_001',
        'external_id' => $pendingItem['id'],
        'status' => 'FAILED',
        'failure_code' => 'TEMPORARY_BANK_NETWORK_ERROR',
        'failure_reason' => 'BCA BI-FAST timeout',
    ])->assertStatus(202)
        ->assertJsonPath('status', 'accepted');

    $bankAfterAsyncFail = (float) DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $env['bank_account_id'])->value('balance');
    expect($bankAfterAsyncFail)->toBe(500000000.0);

    // Replay same FAILED webhook -> ignored & ZERO double reversal
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-CALLBACK-TOKEN' => 'test_xendit_callback_token',
    ])->postJson('https://app.japra.com/api/webhooks/xendit/disbursements', [
        'id' => 'disb_live_pending_001',
        'external_id' => $pendingItem['id'],
        'status' => 'FAILED',
        'failure_code' => 'TEMPORARY_BANK_NETWORK_ERROR',
    ])->assertStatus(200)
        ->assertJsonPath('status', 'duplicate_ignored');

    expect((float) DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $env['bank_account_id'])->value('balance'))->toBe(500000000.0);

    // Selective Retry both failed items now succeeds via Http::fake() -> DISBURSED & COMPLETED
    $xenditPhase = 'retry';

    login4B($this, $env['acc_email']);
    $retryRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/retry-failed-payouts", [
            'updates' => [[
                'payout_item_id' => $failedItem['id'],
                'bank_code' => 'MANDIRI',
                'bank_account_number' => '111000999888',
                'bank_account_holder' => 'Siti Aminah Verified',
            ]],
        ]);

    $retryRes->assertStatus(200)
        ->assertJsonPath('retried_count', 2)
        ->assertJsonPath('data.status', 'DISBURSED')
        ->assertJsonPath('data.payout_batch.status', 'COMPLETED');

    $retriedTotalNet = (float) $retryRes->json('data.total_net_amount');
    expect((float) DB::connection('pgsql_super_admin')->table('cash_bank_accounts')
        ->where('id', $env['bank_account_id'])->value('balance'))->toBe(500000000.0 - $retriedTotalNet);
});

it('exports formula-safe Indonesian bank mass transfer files (BCA, Mandiri, BNI, BRI), enforces bank account validation, and confirms manual settlement with SoD', function (): void {
    $env = bootstrapSubBatch4BWorkspace($this, 's4bb');

    login4B($this, $env['hr_email']);
    $empRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/hr/staff', [
        'branch_id' => $env['branch_id'],
        'full_name' => '=CMD|calc',
        'bank_code' => 'BCA',
        'bank_account_number' => '',
        'monthly_base_salary' => 4500000,
    ])->assertStatus(201);
    $empId = (string) $empRes->json('data.id');

    $runRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-12',
            'entries' => [['employee_id' => $empId]],
        ])->assertStatus(201);
    $batchId = (string) $runRes->json('data.0.id');

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/submit")->assertStatus(200);
    login4B($this, $env['acc_email']);
    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/verify")->assertStatus(200);
    login4B($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.$verifyRes->json('approval_item_id').'/approve', ['version' => 1])
        ->assertStatus(200);

    // BANK_FILE_EXPORT blocks invalid bank account before GL posting
    login4B($this, $env['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/disburse", [
            'cash_bank_account_id' => $env['bank_account_id'],
            'payment_channel' => 'BANK_FILE_EXPORT',
            'bank_export_format' => 'BCA_KLIKBISNIS',
        ])->assertStatus(422)
        ->assertJsonPath('error', 'PAYROLL_BANK_ACCOUNT_INVALID');

    // Update valid account number while keeping malicious leading `=` in account holder to verify CSV sanitization
    login4B($this, $env['hr_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->patchJson("https://app.japra.com/api/hr/staff/{$empId}", [
        'bank_code' => 'BCA',
        'bank_account_number' => '8001234567',
        'bank_account_holder' => '=SUM(1+1)',
    ])->assertStatus(200);

    login4B($this, $env['acc_email']);
    $disbRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/disburse", [
            'cash_bank_account_id' => $env['bank_account_id'],
            'payment_channel' => 'BANK_FILE_EXPORT',
            'bank_export_format' => 'BCA_KLIKBISNIS',
        ])->assertStatus(200);
    expect($disbRes->json('data.payout_batch.channel'))->toBe('BANK_FILE_EXPORT')
        ->and($disbRes->json('data.payout_batch.items.0.transfer_status'))->toBe('PENDING');

    foreach (['BCA_KLIKBISNIS', 'MANDIRI_MCM', 'BNI', 'BRI'] as $format) {
        $csvRes = $this->withHeaders(['Host' => 'app.japra.com'])
            ->get("https://app.japra.com/api/hr/payroll/batches/{$batchId}/bank-export?format={$format}")
            ->assertStatus(200);
        $body = $csvRes->getContent();
        expect($body)->toContain("'=SUM(1+1)")
            ->and($body)->toContain('8001234567');
    }

    // HR_PAYROLL role cannot bypass Accountant/TA SoD on manual bank confirmation
    login4B($this, $env['hr_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/bank-transfer/confirm", [
            'manual_transfer_reference' => 'TRX-BCA-001',
        ])->assertStatus(403);

    // Accountant confirms manual bank transfer
    login4B($this, $env['acc_email']);
    $confirmRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/bank-transfer/confirm", [
            'manual_transfer_reference' => 'TRX-BCA-202612-001',
        ])->assertStatus(200);
    expect($confirmRes->json('data.payout_batch.status'))->toBe('COMPLETED')
        ->and($confirmRes->json('data.payout_batch.manual_transfer_reference'))->toBe('TRX-BCA-202612-001')
        ->and($confirmRes->json('data.payout_batch.items.0.transfer_status'))->toBe('DISBURSED');
});

it('generates regular & THR payslip PDFs, supports DDMMYYYY & TaxVault NIK PDF encryption, enforces RBAC/audit, and distributes idempotently via Email & WhatsApp', function (): void {
    $env = bootstrapSubBatch4BWorkspace($this, 's4bp');

    login4B($this, $env['hr_email']);
    $emp1Res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/hr/staff', [
        'branch_id' => $env['branch_id'],
        'user_id' => $env['cashier_user_id'],
        'full_name' => 'Rina Kartika',
        'contact_email' => 'rina@japra.test',
        'phone_number' => '081211112222',
        'bank_code' => 'BCA',
        'bank_account_number' => '5556667778',
        'bank_account_holder' => 'Rina Kartika',
        'monthly_base_salary' => 7000000,
        'nik' => '3174011508950001',
        'npwp' => '1234567890123456',
        'birth_date' => '1995-08-15',
        'joined_at' => '2024-01-01',
    ])->assertStatus(201);
    $emp1Id = (string) $emp1Res->json('data.id');

    $emp2Res = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/hr/staff', [
        'branch_id' => $env['branch_id'],
        'full_name' => 'Doni Tanpa Email',
        'bank_code' => 'BRI',
        'bank_account_number' => '7778889990',
        'bank_account_holder' => 'Doni Tanpa Email',
        'monthly_base_salary' => 4500000,
        'joined_at' => '2024-01-01',
    ])->assertStatus(201);
    $emp2Id = (string) $emp2Res->json('data.id');

    // Configure tenant default payslip encryption mode = BIRTH_DATE
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->putJson('https://app.japra.com/api/hr/payroll/statutory-config', [
            'payslip_password_mode' => 'BIRTH_DATE',
            'company_npwp' => '0123456789012345',
        ])->assertStatus(200)
        ->assertJsonPath('data.payslip_password_mode', 'BIRTH_DATE');

    // Run THR batch + approve & disburse via BANK_TRANSFER
    $thrRun = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson('https://app.japra.com/api/hr/payroll/batches', [
            'branch_id' => $env['branch_id'],
            'period_year_month' => '2026-03',
            'run_type' => 'THR',
            'thr_holiday_date' => '2026-03-20',
            'entries' => [
                ['employee_id' => $emp1Id, 'pph21_mode' => 'GROSS'],
                ['employee_id' => $emp2Id, 'pph21_mode' => 'GROSS'],
            ],
        ])->assertStatus(201);
    $batchId = (string) $thrRun->json('data.0.id');
    $items = collect($thrRun->json('data.0.items'));
    $item1Id = (string) $items->firstWhere('employee_id', $emp1Id)['id'];
    $item2Id = (string) $items->firstWhere('employee_id', $emp2Id)['id'];

    $this->withHeaders(['Host' => 'app.japra.com'])->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/submit")->assertStatus(200);
    login4B($this, $env['acc_email']);
    $verifyRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/verify")->assertStatus(200);
    login4B($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/approvals/'.$verifyRes->json('approval_item_id').'/approve', ['version' => 1])
        ->assertStatus(200);
    login4B($this, $env['acc_email']);
    $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/disburse", [
            'cash_bank_account_id' => $env['bank_account_id'],
            'payment_channel' => 'BANK_TRANSFER',
        ])->assertStatus(200);

    // 1. Cashier (hr.view) can download own encrypted THR payslip with DDMMYYYY password
    login4B($this, $env['cashier_email']);
    $pdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/batches/{$batchId}/items/{$item1Id}/payslip");
    $pdfRes->assertStatus(200)
        ->assertHeader('X-Payslip-Password-Protected', 'true');
    $pdfBytes = $pdfRes->getContent();
    expect($pdfBytes)->toStartWith('%PDF-1.4')
        ->and($pdfBytes)->toContain('/Filter /Standard');

    // Verify PDF encryption actually unlocks with `15081995` (DDMMYYYY) and rejects wrong password
    preg_match('/\/P (-?\d+) \/O <([0-9a-f]+)> \/U <([0-9a-f]+)>/', $pdfBytes, $encMatches);
    preg_match('/\/ID \[<([0-9a-f]+)>/', $pdfBytes, $idMatches);
    expect($encMatches)->toHaveCount(4)->and($idMatches)->toHaveCount(2);
    expect(PdfEncryptionHelper::verifyUserPassword('15081995', $encMatches[2], $encMatches[3], (int) $encMatches[1], $idMatches[1]))
        ->not->toBeNull();
    expect(PdfEncryptionHelper::verifyUserPassword('00000000', $encMatches[2], $encMatches[3], (int) $encMatches[1], $idMatches[1]))
        ->toBeNull();

    // Cashier blocked from downloading emp2's slip
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/batches/{$batchId}/items/{$item2Id}/payslip")
        ->assertStatus(403);

    // 2. NIK encryption mode decrypts NIK from TaxVault in-memory & logs vault access without plaintext NIK
    login4B($this, $env['hr_email']);
    $nikPdfRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->get("https://app.japra.com/api/hr/payroll/batches/{$batchId}/items/{$item1Id}/payslip?password_mode=NIK")
        ->assertStatus(200)
        ->assertHeader('X-Payslip-Password-Protected', 'true');
    $nikPdf = $nikPdfRes->getContent();
    preg_match('/\/P (-?\d+) \/O <([0-9a-f]+)> \/U <([0-9a-f]+)>/', $nikPdf, $nikEnc);
    preg_match('/\/ID \[<([0-9a-f]+)>/', $nikPdf, $nikId);
    expect(PdfEncryptionHelper::verifyUserPassword('3174011508950001', $nikEnc[2], $nikEnc[3], (int) $nikEnc[1], $nikId[1]))
        ->not->toBeNull();

    $vaultAudit = DB::connection('pgsql_super_admin')->table('activity_logs')
        ->where('tenant_id', $env['tenant_id'])
        ->where('event_type', 'TAX_VAULT_PAYSLIP_PASSWORD_ACCESS')
        ->latest('created_at')
        ->first();
    expect($vaultAudit)->not->toBeNull()
        ->and((string) $vaultAudit->audit_metadata)->not->toContain('3174011508950001');

    // 3. Distribute via Email & WhatsApp (Mail::fake + Http::fake for WA)
    Mail::fake();
    config(['services.whatsapp.endpoint' => 'https://wa.gateway.test/messages', 'services.whatsapp.token' => 'wa_secret']);
    $waSentUrl = null;
    Http::fake([
        'https://wa.gateway.test/messages' => static function (HttpClientRequest $req) use (&$waSentUrl) {
            $msg = (string) ($req->data()['message'] ?? '');
            if (preg_match('/https:\/\/[^\s]+/', $msg, $m)) {
                $waSentUrl = $m[0];
            }

            return Http::response(['message_id' => 'wamid_test_001'], 200);
        },
    ]);

    $distRes = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/payslips/distribute", [
            'channels' => ['EMAIL', 'WHATSAPP'],
        ])->assertStatus(200);

    expect($distRes->json('summary.sent'))->toBe(2)
        ->and($distRes->json('summary.failed'))->toBe(2);

    Mail::assertSent(PayslipMail::class, 1);
    expect($waSentUrl)->not->toBeNull();

    // Signed URL from WhatsApp serves the PDF cleanly
    $this->get((string) $waSentUrl)->assertStatus(200)
        ->assertHeader('Content-Type', 'application/pdf');

    // Re-running without force_resend does NOT resend already SENT payslips to Rina
    $distRes2 = $this->withHeaders(['Host' => 'app.japra.com', 'Idempotency-Key' => Uuid::v7()->toRfc4122()])
        ->postJson("https://app.japra.com/api/hr/payroll/batches/{$batchId}/payslips/distribute", [
            'channels' => ['EMAIL'],
        ])->assertStatus(200);
    Mail::assertSent(PayslipMail::class, 1);
    expect($distRes2->json('data'))->toHaveCount(4);
});
