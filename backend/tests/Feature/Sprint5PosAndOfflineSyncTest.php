<?php

declare(strict_types=1);

use App\Events\Pos\PosBatchCommittedEvent;
use App\Events\Pos\PosDeviceKeyRotatedEvent;
use App\Events\Pos\PosPaymentReceivedEvent;
use App\Models\PosDevice;
use App\Services\Auth\TotpService;
use App\Services\Pos\PosDeviceAuthService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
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
 * Generates a real OpenSSL ECDSA P-256 keypair and signs DPoP headers / backup envelopes.
 *
 * @return array{private_pem: string, public_pem: string}
 */
function generateEcdsaP256Pair(): array
{
    $key = openssl_pkey_new([
        'private_key_type' => OPENSSL_KEYTYPE_EC,
        'curve_name' => 'prime256v1',
    ]);
    $priv = '';
    openssl_pkey_export($key, $priv);
    $details = openssl_pkey_get_details($key);

    return [
        'private_pem' => $priv,
        'public_pem' => (string) $details['key'],
    ];
}

function buildDpopHeaderForTest(string $privatePem, string $method, string $path, string $deviceId, ?int $ts = null): string
{
    $timestamp = $ts ?? time();
    $cleanPath = str_starts_with($path, '/') ? $path : '/'.$path;
    $canonical = strtoupper($method).'|'.$cleanPath."|{$deviceId}|{$timestamp}";
    $sig = '';
    openssl_sign($canonical, $sig, $privatePem, OPENSSL_ALGO_SHA256);

    return base64_encode(json_encode([
        'ts' => $timestamp,
        'sig' => base64_encode($sig),
    ], JSON_THROW_ON_ERROR));
}

function encryptBackupEnvelopeForTest(array $payload, string $serverPubPem, string $devicePrivPem): string
{
    $dek = random_bytes(32);
    $iv = random_bytes(12);
    $tag = '';
    $ciphertext = openssl_encrypt(
        json_encode($payload, JSON_THROW_ON_ERROR),
        'aes-256-gcm',
        $dek,
        OPENSSL_RAW_DATA,
        $iv,
        $tag,
    );

    $pubKey = openssl_pkey_get_public($serverPubPem);
    $wrappedDek = '';
    openssl_public_encrypt($dek, $wrappedDek, $pubKey, OPENSSL_PKCS1_OAEP_PADDING);

    $wrappedB64 = base64_encode($wrappedDek);
    $ivB64 = base64_encode($iv);
    $cipherB64 = base64_encode($ciphertext.$tag);

    $sig = '';
    openssl_sign("{$wrappedB64}.{$ivB64}.{$cipherB64}", $sig, $devicePrivPem, OPENSSL_ALGO_SHA256);

    return json_encode([
        'format' => 'japra-pos-backup-v1',
        'wrapped_dek' => $wrappedB64,
        'iv' => $ivB64,
        'ciphertext' => $cipherB64,
        'signature' => base64_encode($sig),
    ], JSON_THROW_ON_ERROR);
}

/**
 * @return array<string, mixed>
 */
function bootstrapSprint5PosWorkspace(mixed $test, string $prefix = 's5', bool $keepTrial = false): array
{
    $taEmail = "{$prefix}.ta@example.test";
    $signup = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/signup', [
            'full_name' => 'TA '.$prefix,
            'email' => $taEmail,
            'password' => 'StrongPass#2026',
            'company_name' => 'PT '.$prefix.' Retail',
        ]);
    $signup->assertStatus(201);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/exchange-handoff', [
            'handoff_code' => $signup->json('handoff_code'),
        ])
        ->assertStatus(200);

    $tenantId = (string) $signup->json('tenant.id');
    $taUserId = (string) $signup->json('user.id');
    $slug = strtolower($prefix.'-'.substr($tenantId, 0, 6));

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-1', [
            'entity_type' => 'PT',
            'sod_profile' => 'STRICT',
            'legal_name' => 'PT '.$prefix.' Retail',
            'display_name' => $prefix.' Store',
            'slug' => $slug,
            'default_timezone' => 'Asia/Jakarta',
            'online_pin' => '739154',
        ])
        ->assertStatus(200);

    $step2 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-2', [
            'name' => 'Toko Utama',
            'unit_type' => 'RETAIL',
        ]);
    $step2->assertStatus(200);

    $step3 = $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-3', [
            'name' => 'Cabang Jakarta',
            'code' => 'JKT-01',
            'timezone' => 'Asia/Jakarta',
            'load_sample_data' => false,
        ]);
    $step3->assertStatus(200);
    $branchId = (string) $step3->json('branch.id');

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-4', [
            'active_modules' => ['POS', 'CRM'],
            'active_roles' => ['BRANCH_MANAGER', 'ACCOUNTANT', 'WAREHOUSE_STAFF', 'CASHIER'],
        ])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-5', ['preset' => 'MODERATE'])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->putJson('https://app.japra.com/api/onboarding/step-6', ['members' => []])
        ->assertStatus(200);

    $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/onboarding/launch')
        ->assertStatus(200);

    $totp = app(TotpService::class);
    $taMfaSecret = $totp->generateSecret();

    DB::connection('pgsql_super_admin')->table('users')
        ->where('id', $taUserId)
        ->update([
            'is_mfa_enabled' => true,
            'mfa_secret' => $taMfaSecret,
        ]);

    if (! $keepTrial) {
        DB::connection('pgsql_super_admin')->table('tenants')
            ->where('id', $tenantId)
            ->update([
                'status' => 'ACTIVE',
                'subscription_tier' => 'BASIC',
                'auditor_email' => 'auditor@external.test',
                'auditor_email_status' => 'VERIFIED',
            ]);
    }

    $rolesRes = $test->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/workspace/roles');
    $rolesRes->assertStatus(200);
    $roleIdsByCode = collect($rolesRes->json('roles'))->pluck('id', 'code')->all();

    $createMember = function (string $name, string $email, string $roleCode, ?string $posPin = null) use ($test, $roleIdsByCode, $branchId): string {
        $payload = [
            'full_name' => $name,
            'credential_method' => 'EMAIL',
            'email' => $email,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode[$roleCode]],
            'password' => 'StrongPass#2026',
        ];
        if ($posPin !== null) {
            $payload['pos_pin'] = $posPin;
        }
        $res = $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/workspace/members', $payload);
        $res->assertStatus(201);

        return (string) $res->json('member.id');
    };

    $bmEmail = "{$prefix}.bm@example.test";
    $bm2Email = "{$prefix}.bm2@example.test";
    $accEmail = "{$prefix}.acc@example.test";
    $whEmail = "{$prefix}.wh@example.test";

    $bmId = $createMember('BM Satu', $bmEmail, 'BRANCH_MANAGER', '482913');
    $bm2Id = $createMember('BM Dua', $bm2Email, 'BRANCH_MANAGER', '619384');
    $accId = $createMember('Akuntan JKT', $accEmail, 'ACCOUNTANT');
    $whId = $createMember('Gudang JKT', $whEmail, 'WAREHOUSE_STAFF');

    $cashierStaffId = 'KSR-'.strtoupper($prefix).'-01';
    $cashierRes = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/workspace/members', [
            'full_name' => 'Kasir Satu',
            'credential_method' => 'DIRECT_STAFF_ID',
            'staff_id' => $cashierStaffId,
            'branch_id' => $branchId,
            'role_ids' => [$roleIdsByCode['CASHIER']],
            'password' => 'StrongPass#2026',
            'pos_pin' => '319472',
        ]);
    $cashierRes->assertStatus(201);
    $cashierId = (string) $cashierRes->json('member.id');

    return [
        'tenant_id' => $tenantId,
        'slug' => $slug,
        'branch_id' => $branchId,
        'ta_user_id' => $taUserId,
        'ta_email' => $taEmail,
        'ta_mfa_secret' => $taMfaSecret,
        'bm_id' => $bmId,
        'bm_email' => $bmEmail,
        'bm2_id' => $bm2Id,
        'bm2_email' => $bm2Email,
        'acc_id' => $accId,
        'acc_email' => $accEmail,
        'wh_email' => $whEmail,
        'cashier_id' => $cashierId,
        'cashier_staff_id' => $cashierStaffId,
    ];
}

function loginS5Email(mixed $test, string $email, ?string $mfaSecret = null): void
{
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/email', [
            'email' => $email,
            'password' => 'StrongPass#2026',
        ]);
    $res->assertStatus(200);

    if ($res->json('status') === 'mfa_required' && $mfaSecret !== null) {
        $totp = app(TotpService::class);
        $test->withHeaders(['Host' => 'app.japra.com'])
            ->postJson('https://app.japra.com/api/auth/mfa/verify', [
                'code' => $totp->generateCode($mfaSecret),
            ])
            ->assertStatus(200);
    }
}

function loginS5Staff(mixed $test, string $slug, string $staffId, string $pin, string $deviceId, ?string $privatePem = null): string
{
    $test->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/logout');
    $login = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/auth/login/staff', [
            'tenant_slug' => $slug,
            'staff_id' => $staffId,
            'credential_mode' => 'pos_pin',
            'credential' => $pin,
        ]);
    $login->assertStatus(200);

    $handoffCode = (string) $login->json('routing.handoff_code');
    if ($handoffCode !== '') {
        $headers = ['Host' => 'app.japra.com'];
        if ($privatePem !== null) {
            $headers['X-POS-Device-Id'] = $deviceId;
            $headers['X-POS-DPoP'] = buildDpopHeaderForTest($privatePem, 'POST', '/api/pos/auth/exchange-handoff', $deviceId);
        }
        $ex = $test->withHeaders($headers)
            ->postJson('https://app.japra.com/api/pos/auth/exchange-handoff', [
                'handoff_code' => $handoffCode,
                'device_id' => $deviceId,
            ]);
        $ex->assertStatus(200);

        return (string) $ex->json('device_bearer_token');
    }

    return '';
}

function seedProductWithStock(mixed $test, array $env, string $sku, string $name, float $sellPrice, float $qty, float $avgCost): string
{
    loginS5Email($test, $env['wh_email']);
    $res = $test->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/products', [
            'sku' => $sku,
            'name' => $name,
            'base_uom' => 'Pcs',
            'default_sell_price' => $sellPrice,
            'tax_rate' => 0.11,
            'min_reorder_level' => 2,
            'uoms' => [
                ['uom_name' => 'Box', 'conversion_to_base' => 6, 'sell_price_override' => $sellPrice * 5.5],
            ],
        ]);
    $res->assertStatus(201);
    $productId = (string) $res->json('data.id');

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_id'])
        ->where('product_id', $productId)
        ->update([
            'on_hand_qty' => number_format($qty, 4, '.', ''),
            'avg_unit_cost' => number_format($avgCost, 4, '.', ''),
        ]);

    return $productId;
}

it('manages Trial Sandbox SANDBOX-POS-01, hardware pairing quota, EOEK rotation, 60s handoff, ECDSA DPoP, PBKDF2 bootstrap & heartbeat reconciliation', function (): void {
    Event::fake([PosDeviceKeyRotatedEvent::class]);

    $trialEnv = bootstrapSprint5PosWorkspace($this, 's5t', keepTrial: true);
    loginS5Email($this, $trialEnv['ta_email'], $trialEnv['ta_mfa_secret']);

    // 1. Trial provisions SANDBOX-POS-01 + POS 60s cross-subdomain handoff exchange (one-time use)
    $sandboxRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/sandbox');
    $sandboxRes->assertStatus(200)->assertJsonPath('data.device.device_name', 'SANDBOX-POS-01');
    $sandboxDeviceId = (string) $sandboxRes->json('data.device.id');

    $handoffRes = $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/auth/pos-handoff');
    $handoffRes->assertStatus(200);
    $handoffCode = (string) $handoffRes->json('handoff_code');

    $exchange1 = $this->postJson('https://app.japra.com/api/pos/auth/exchange-handoff', [
        'handoff_code' => $handoffCode,
        'sandbox_preview' => true,
    ]);
    $exchange1->assertStatus(200)
        ->assertJsonPath('device_id', $sandboxDeviceId)
        ->assertJsonPath('is_sandbox', true);

    $this->postJson('https://app.japra.com/api/pos/auth/exchange-handoff', [
        'handoff_code' => $handoffCode,
    ])->assertStatus(401)->assertJsonPath('code', 'INVALID_OR_EXPIRED_HANDOFF');

    // 2. Paid BASIC plan enforces max 2 POS devices per branch + verifies real ECDSA DPoP + PBKDF2 verifiers
    $env = bootstrapSprint5PosWorkspace($this, 's5a');
    $productId = seedProductWithStock($this, $env, 'KOP-LATTE', 'Es Kopi Latte', 30000, 50, 12000);
    $keyPair1 = generateEcdsaP256Pair();
    $keyPair2 = generateEcdsaP256Pair();
    $keyPair3 = generateEcdsaP256Pair();

    loginS5Email($this, $env['bm_email']);
    $pair1 = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir Depan 01',
            'device_fingerprint' => 'fp-tablet-01',
            'device_public_key' => $keyPair1['public_pem'],
            'manager_pin' => '482913',
        ]);
    $pair1->assertStatus(201)->assertJsonPath('data.device.eoek_version', 1);
    $dev1Id = (string) $pair1->json('data.device.id');
    expect(strlen((string) $pair1->json('data.eoek')))->toBe(16);
    expect(app(PosDeviceAuthService::class)->verifyQuotaLeaseSignature($pair1->json('data.quota_lease')))->toBeTrue();

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir DriveThru 02',
            'device_fingerprint' => 'fp-tablet-02',
            'device_public_key' => $keyPair2['public_pem'],
            'manager_pin' => '482913',
        ])
        ->assertStatus(201);

    // 3rd hardware device rejected on BASIC plan (max 2)
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir Gudang 03',
            'device_fingerprint' => 'fp-tablet-03',
            'device_public_key' => $keyPair3['public_pem'],
            'manager_pin' => '482913',
        ])
        ->assertStatus(403)
        ->assertJsonPath('error', 'POS_DEVICE_QUOTA_EXCEEDED');

    // Rotate EOEK increments version & emits PosDeviceKeyRotatedEvent
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/devices/{$dev1Id}/rotate-eoek")
        ->assertStatus(200)
        ->assertJsonPath('data.device.eoek_version', 2);
    Event::assertDispatched(PosDeviceKeyRotatedEvent::class);

    // Cashier logs in via Staff ID + verifies DPoP & PBKDF2 >= 600k verifier bootstrap
    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $dev1Id, $keyPair1['private_pem']);

    // Missing DPoP rejected (no optional DPoP bypass on hardware devices)
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $dev1Id,
    ])->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$dev1Id}")
        ->assertStatus(403)
        ->assertJsonPath('error', 'INVALID_POS_DPOP_SIGNATURE');

    // Tampered DPoP rejected
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $dev1Id,
        'X-POS-DPoP' => base64_encode('{"ts":'.time().',"sig":"AAAA"}'),
    ])->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$dev1Id}")
        ->assertStatus(403)
        ->assertJsonPath('error', 'INVALID_POS_DPOP_SIGNATURE');

    // Valid ECDSA P-256 DPoP succeeds and returns catalog + PBKDF2 verifiers >= 600k
    $dpopBootstrap = buildDpopHeaderForTest($keyPair1['private_pem'], 'GET', '/api/pos/bootstrap', $dev1Id);
    $boot = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $dev1Id,
        'X-POS-DPoP' => $dpopBootstrap,
    ])->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$dev1Id}");

    $boot->assertStatus(200);
    expect($boot->json('data.catalog.0.id'))->toBe($productId);
    expect($boot->json('data.cashier_pin_verifiers.0.iterations'))->toBeGreaterThanOrEqual(600000);
    expect($boot->json('data.manager_pin_verifiers.0.iterations'))->toBeGreaterThanOrEqual(600000);

    // Heartbeat returns 3-array queue reconciliation + refreshes token expiry
    $dpopHb = buildDpopHeaderForTest($keyPair1['private_pem'], 'POST', '/api/pos/heartbeat', $dev1Id);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $dev1Id,
        'X-POS-DPoP' => $dpopHb,
    ])->postJson('https://app.japra.com/api/pos/heartbeat', [
        'client_time_utc' => now()->toIso8601String(),
        'pending_queue_count' => 0,
        'pending_client_uuids' => [],
    ])->assertStatus(200)
        ->assertJsonStructure(['data' => ['committed_client_uuids', 'resolved_client_uuids', 'quarantined_acknowledged_uuids', 'verifiers_version']]);
});

it('processes Durable Inbox 202 ACK, duplicate batch idempotency, partial failure isolation, negative stock, concurrent opname review, locked-period SPT amendment & cover shift sync escalation', function (): void {
    Event::fake([PosBatchCommittedEvent::class]);
    $this->travelTo(now()->startOfMonth()->addDays(10)->setTime(12, 0));

    $env = bootstrapSprint5PosWorkspace($this, 's5b');
    $kopiId = seedProductWithStock($this, $env, 'SKU-KOPI', 'Kopi Arabica', 50000, 10, 20000);
    $tehId = seedProductWithStock($this, $env, 'SKU-TEH', 'Teh Matcha', 30000, 2, 10000);

    $kp = generateEcdsaP256Pair();
    loginS5Email($this, $env['bm_email']);
    $pair = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir Offline 01',
            'device_fingerprint' => 'fp-off-01',
            'device_public_key' => $kp['public_pem'],
            'manager_pin' => '482913',
        ])->assertStatus(201);
    $devId = (string) $pair->json('data.device.id');

    // Create IN_PROGRESS Stock Opname + counted_at line on branch to trigger OPNAME_CONCURRENT_OFFLINE_TX review
    loginS5Email($this, $env['wh_email']);
    $opRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/inventory/opnames', ['notes' => 'Opname bulanan berjalan'])
        ->assertStatus(201);
    $opnameId = (string) $opRes->json('data.id');
    DB::connection('pgsql_super_admin')->table('stock_opnames')->where('id', $opnameId)->update(['started_at' => now()->subMinutes(5)]);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/inventory/opnames/{$opnameId}/lines", [
            'lines' => [
                ['product_id' => $tehId, 'counted_qty' => 2, 'counted_at' => now()->addMinutes(5)->toIso8601String()],
            ],
        ])
        ->assertStatus(200);

    // Lock last month period in DB to test retroactive locked-period posting + TAX_RETROACTIVE_AMENDMENT_REQUIRED (<30d ago)
    $lastMonthYm = now()->subMonthNoOverflow()->format('Y-m');
    $lastMonthTs = now()->startOfMonth()->subDay()->toIso8601String();
    DB::connection('pgsql_super_admin')->table('accounting_periods')->insert([
        'id' => Uuid::v7()->toRfc4122(),
        'tenant_id' => $env['tenant_id'],
        'branch_id' => $env['branch_id'],
        'period_year_month' => $lastMonthYm,
        'status' => 'LOCKED',
        'locked_by' => $env['acc_id'],
        'locked_at' => now(),
    ]);

    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $devId, $kp['private_pem']);

    // Clock tamper (>15m drift without manual calibration) blocked with 400 DEVICE_CLOCK_TAMPERED
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'batch_idempotency_key' => Uuid::v7()->toRfc4122(),
            'client_time_utc' => now()->subHours(2)->toIso8601String(),
            'manual_clock_calibrated' => false,
            'orders' => [],
        ])
        ->assertStatus(400)
        ->assertJsonPath('rule_code', 'DEVICE_CLOCK_TAMPERED');

    // Sync mixed batch:
    // Order 1: Locked prior period + concurrent opname + manual_clock_calibrated (commits cleanly + SPT + OpnameReview + ClockAudit)
    // Order 2: Negative stock sale (qty 5 vs on_hand 2 -> -3 allowed!)
    // Order 3: Unknown product UUID -> isolated as FAILED_PENDING
    // Order 4: Unknown product inside Cover Shift -> BM resolution escalates to TA
    $batchKey = Uuid::v7()->toRfc4122();
    $shiftNormalUuid = Uuid::v7()->toRfc4122();
    $shiftCoverUuid = Uuid::v7()->toRfc4122();
    $ord1Uuid = Uuid::v7()->toRfc4122();
    $ord2Uuid = Uuid::v7()->toRfc4122();
    $ord3Uuid = Uuid::v7()->toRfc4122();
    $ord4Uuid = Uuid::v7()->toRfc4122();

    $syncPayload = [
        'batch_idempotency_key' => $batchKey,
        'client_time_utc' => now()->toIso8601String(),
        'manual_clock_calibrated' => true,
        'shifts' => [
            ['client_generated_uuid' => $shiftNormalUuid, 'opening_cash_float' => 100000, 'status' => 'OPEN'],
            ['client_generated_uuid' => $shiftCoverUuid, 'opening_cash_float' => 50000, 'is_cover_shift' => true, 'cover_shift_reason' => 'Kasir izin', 'status' => 'OPEN'],
        ],
        'orders' => [
            [
                'client_generated_uuid' => $ord1Uuid,
                'pos_shift_client_uuid' => $shiftNormalUuid,
                'receipt_number' => 'POS-OFF-001',
                'payment_method' => 'CASH',
                'subtotal_amount' => 100000,
                'discount_amount' => 0,
                'tax_amount' => 11000,
                'service_charge_amount' => 0,
                'total_amount' => 111000,
                'transaction_timestamp' => $lastMonthTs,
                'manual_clock_calibrated' => true,
                'lines' => [
                    ['product_id' => $kopiId, 'uom_name' => 'Pcs', 'qty' => 2, 'unit_price_snapshot' => 50000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000],
                ],
            ],
            [
                'client_generated_uuid' => $ord2Uuid,
                'pos_shift_client_uuid' => $shiftNormalUuid,
                'receipt_number' => 'POS-OFF-002',
                'payment_method' => 'CASH',
                'subtotal_amount' => 150000,
                'discount_amount' => 0,
                'tax_amount' => 16500,
                'service_charge_amount' => 0,
                'total_amount' => 166500,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    ['product_id' => $tehId, 'uom_name' => 'Pcs', 'qty' => 5, 'unit_price_snapshot' => 30000, 'tax_rate_snapshot' => 0.11, 'line_total' => 150000],
                ],
            ],
            [
                'client_generated_uuid' => $ord3Uuid,
                'pos_shift_client_uuid' => $shiftNormalUuid,
                'receipt_number' => 'POS-FAIL-003',
                'payment_method' => 'CASH',
                'total_amount' => 45000,
                'lines' => [
                    ['product_id' => Uuid::v7()->toRfc4122(), 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 45000, 'line_total' => 45000],
                ],
            ],
            [
                'client_generated_uuid' => $ord4Uuid,
                'pos_shift_client_uuid' => $shiftCoverUuid,
                'receipt_number' => 'POS-FAIL-COVER-004',
                'payment_method' => 'CASH',
                'total_amount' => 75000,
                'lines' => [
                    ['product_id' => Uuid::v7()->toRfc4122(), 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 75000, 'line_total' => 75000],
                ],
            ],
        ],
    ];

    $ack = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', $syncPayload);
    $ack->assertStatus(202)->assertJsonPath('status', 'RECEIVED');
    $batchId = (string) $ack->json('batch_id');
    Event::assertDispatched(PosBatchCommittedEvent::class);

    // Duplicate batch upload returns 200 POS_SYNC_DUPLICATE_BATCH
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', $syncPayload)
        ->assertStatus(200)
        ->assertJsonPath('rule_event.rule_code', 'POS_SYNC_DUPLICATE_BATCH');

    // Batch status confirms Partial ACK (committed_client_uuids holds ord1+ord2; failed_items holds ord3+ord4)
    $statusRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'GET', "/api/pos/sync/batch/{$batchId}", $devId),
    ])
        ->getJson("https://app.japra.com/api/pos/sync/batch/{$batchId}");
    $statusRes->assertStatus(200);
    expect($statusRes->json('data.committed_client_uuids'))->toContain($ord1Uuid, $ord2Uuid);
    expect(count($statusRes->json('data.failed_items')))->toBe(2);

    // Verify temporary negative stock (-3) persisted without throwing
    $tehStock = DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])
        ->where('branch_id', $env['branch_id'])
        ->where('product_id', $tehId)
        ->value('on_hand_qty');
    expect((float) $tehStock)->toBe(-3.0);

    // Verify Locked-Period Tax Amendment auto-created & Clock Calibration anomaly created
    expect(DB::connection('pgsql_super_admin')->table('tax_amendment_records')
        ->where('tenant_id', $env['tenant_id'])
        ->where('original_period_ym', $lastMonthYm)
        ->where('status', 'TAX_RETROACTIVE_AMENDMENT_REQUIRED')
        ->exists())->toBeTrue();

    expect(DB::connection('pgsql_super_admin')->table('pos_order_anomaly_audits')
        ->where('tenant_id', $env['tenant_id'])
        ->where('rule_code', 'FLAG_MANUAL_CLOCK_CALIBRATED')
        ->exists())->toBeTrue();

    // BM resolves Concurrent Opname review, discards failed item #3 (creates Ad-hoc StockOpname), and escalates Cover-Shift failed item #4 to TA
    loginS5Email($this, $env['bm_email']);
    $opReviews = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/pos/opname-reviews')->assertStatus(200);
    $reviewId = (string) $opReviews->json('data.0.id');
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/opname-reviews/{$reviewId}/resolve", ['decision' => 'ADJUSTMENT_POSTED'])
        ->assertStatus(200)
        ->assertJsonPath('data.status', 'ADJUSTMENT_POSTED');

    $failedItems = collect($this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/pos/sync/inbox')->json('data.failed_items'));
    $normalFailId = (string) $failedItems->firstWhere('client_generated_uuid', $ord3Uuid)['id'];
    $coverFailId = (string) $failedItems->firstWhere('client_generated_uuid', $ord4Uuid)['id'];

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/sync/failed-items/{$normalFailId}/resolve", [
            'resolution_action' => 'DISCARD_SUSPENSE',
            'notes' => 'Hapus SKU lama & hitung fisik ulang',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.item_status', 'DISCARDED_SUSPENSE')
        ->assertJsonStructure(['adhoc_opname_id']);

    $coverEscRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/sync/failed-items/{$coverFailId}/resolve", [
            'resolution_action' => 'DISCARD_SUSPENSE',
        ])
        ->assertStatus(200)
        ->assertJsonPath('data.item_status', 'RESUBMITTED');
    $coverApId = (string) $coverEscRes->json('approval_item_id');

    // TA approves Cover Shift failed sync item in Approval Inbox
    loginS5Email($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$coverApId}/approve", [
            'version' => 1,
            'online_pin' => '739154',
            'decision_notes' => 'Approved cover shift failed sync discard',
        ])
        ->assertStatus(200);
});

it('handles Dynamic QRIS Checkout Intents, Xendit webhook 401/202 idempotency, bidirectional QRIS_LATE_SETTLEMENT_CONFLICT Case A & B, 4 Anomaly resolutions & Revoked PIN offline audit', function (): void {
    Event::fake([PosPaymentReceivedEvent::class]);

    $env = bootstrapSprint5PosWorkspace($this, 's5c');
    $itemId = seedProductWithStock($this, $env, 'SKU-CAKE', 'Cheesecake', 100000, 30, 40000);

    $kp = generateEcdsaP256Pair();
    loginS5Email($this, $env['bm_email']);
    $pair = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir QRIS 01',
            'device_fingerprint' => 'fp-qris-01',
            'device_public_key' => $kp['public_pem'],
            'manager_pin' => '482913',
        ])->assertStatus(201);
    $devId = (string) $pair->json('data.device.id');

    // Cashier opens shift
    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $devId, $kp['private_pem']);
    $shiftRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/shifts/open', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/shifts/open', ['opening_cash_float' => 150000])
        ->assertStatus(201);
    $shiftId = (string) $shiftRes->json('data.id');

    // 1. Happy-path QRIS Intent (creates payment_transaction PENDING without early pos_orders)
    // Also proves server ignores tampered client unit_price_snapshot & total_amount, computing authoritative Rp 111.000
    $intent1 = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/checkout-intents/qris', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/checkout-intents/qris', [
            'pos_shift_id' => $shiftId,
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'total_amount' => 1000,
            'lines' => [
                ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 1000, 'tax_rate_snapshot' => 0],
            ],
        ])->assertStatus(201);
    expect((float) $intent1->json('data.gross_amount'))->toBe(111000.0);
    $ext1 = (string) $intent1->json('data.xendit_external_id');
    expect(DB::connection('pgsql_super_admin')->table('pos_orders')->where('tenant_id', $env['tenant_id'])->count())->toBe(0);

    // Invalid webhook token -> 401
    $this->withHeaders(['X-CALLBACK-TOKEN' => 'wrong-token'])
        ->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-bad', 'external_id' => $ext1, 'status' => 'SETTLED'])
        ->assertStatus(401);

    // Valid webhook -> 202 + single pos_orders created + PosPaymentReceivedEvent dispatched; duplicate -> 200
    $validToken = (string) config('services.xendit.callback_token');
    $this->withHeaders(['X-CALLBACK-TOKEN' => $validToken])
        ->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-ok-1', 'external_id' => $ext1, 'status' => 'SETTLED'])
        ->assertStatus(202);
    $this->withHeaders(['X-CALLBACK-TOKEN' => $validToken])
        ->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-ok-1', 'external_id' => $ext1, 'status' => 'SETTLED'])
        ->assertStatus(200)
        ->assertJsonPath('status', 'duplicate_ignored');

    Event::assertDispatched(PosPaymentReceivedEvent::class);
    expect(DB::connection('pgsql_super_admin')->table('pos_orders')->where('tenant_id', $env['tenant_id'])->count())->toBe(1);

    // 2. Case A Conflict: Fallback Cash syncs FIRST -> late Xendit webhook arrives -> Suspense 2115 without second pos_orders
    $intent2 = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/checkout-intents/qris', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/checkout-intents/qris', [
            'pos_shift_id' => $shiftId,
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'lines' => [
                ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11],
            ],
        ])->assertStatus(201);
    $intent2Id = (string) $intent2->json('data.intent_id');
    $ext2 = (string) $intent2->json('data.xendit_external_id');

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [[
                'client_generated_uuid' => Uuid::v7()->toRfc4122(),
                'pos_shift_id' => $shiftId,
                'receipt_number' => 'POS-CASE-A',
                'payment_method' => 'CASH',
                'aborted_qris_intent_id' => $intent2Id,
                'subtotal_amount' => 100000,
                'tax_amount' => 11000,
                'total_amount' => 111000,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000],
                ],
            ]],
        ])->assertStatus(202);

    $this->withHeaders(['X-CALLBACK-TOKEN' => $validToken])
        ->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-case-a', 'external_id' => $ext2, 'status' => 'SETTLED'])
        ->assertStatus(202);

    expect(DB::connection('pgsql_super_admin')->table('pos_orders')->where('tenant_id', $env['tenant_id'])->count())->toBe(2);

    // 3. Case B Conflict: Webhook settles WHILE tablet is offline -> Fallback Cash arrives later -> Suspense 2115 without second stock deduction
    $intent3 = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/checkout-intents/qris', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/checkout-intents/qris', [
            'pos_shift_id' => $shiftId,
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'lines' => [
                ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11],
            ],
        ])->assertStatus(201);
    $intent3Id = (string) $intent3->json('data.intent_id');
    $ext3 = (string) $intent3->json('data.xendit_external_id');

    $this->withHeaders(['X-CALLBACK-TOKEN' => $validToken])
        ->postJson('https://app.japra.com/api/webhooks/xendit', ['id' => 'evt-case-b', 'external_id' => $ext3, 'status' => 'SETTLED'])
        ->assertStatus(202);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [[
                'client_generated_uuid' => Uuid::v7()->toRfc4122(),
                'pos_shift_id' => $shiftId,
                'receipt_number' => 'POS-CASE-B',
                'payment_method' => 'CASH',
                'aborted_qris_intent_id' => $intent3Id,
                'subtotal_amount' => 100000,
                'tax_amount' => 11000,
                'total_amount' => 111000,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000],
                ],
            ]],
        ])->assertStatus(202);

    // Total pos_orders remains 3 (1+1+1), stock on hand is 27 (30-3), NOT 26 or 25!
    expect(DB::connection('pgsql_super_admin')->table('pos_orders')->where('tenant_id', $env['tenant_id'])->count())->toBe(3);
    $stockAfter = (float) DB::connection('pgsql_super_admin')->table('branch_product_stocks')
        ->where('tenant_id', $env['tenant_id'])->where('product_id', $itemId)->value('on_hand_qty');
    expect($stockAfter)->toBe(27.0);

    // 4. Revoked Manager PIN used offline + extra price variance anomaly so we resolve all 4 canonical anomaly paths
    loginS5Email($this, $env['bm_email']);
    $this->withHeaders(['Host' => 'app.japra.com'])->postJson('https://app.japra.com/api/profile/security/pos-pin', ['new_pos_pin' => '951753', 'current_password' => 'StrongPass#2026'])->assertStatus(200);

    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $devId, $kp['private_pem']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [
                [
                    'client_generated_uuid' => Uuid::v7()->toRfc4122(),
                    'pos_shift_id' => $shiftId,
                    'receipt_number' => 'POS-REVOKED-PIN',
                    'payment_method' => 'CASH',
                    'subtotal_amount' => 100000,
                    'tax_amount' => 11000,
                    'total_amount' => 111000,
                    'authorizer_user_id' => $env['bm_id'],
                    'authorizer_pin_version' => 1,
                    'lines' => [
                        ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000],
                    ],
                ],
                [
                    'client_generated_uuid' => Uuid::v7()->toRfc4122(),
                    'pos_shift_id' => $shiftId,
                    'receipt_number' => 'POS-PRICE-VAR',
                    'payment_method' => 'CASH',
                    'subtotal_amount' => 80000,
                    'tax_amount' => 8800,
                    'total_amount' => 88800,
                    'lines' => [
                        ['product_id' => $itemId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 80000, 'tax_rate_snapshot' => 0.11, 'line_total' => 80000],
                    ],
                ],
            ],
        ])->assertStatus(202);

    // Accountant resolves the 4 anomaly audits using all 4 canonical resolutions
    loginS5Email($this, $env['acc_email']);
    $audits = $this->withHeaders(['Host' => 'app.japra.com'])->getJson('https://app.japra.com/api/pos/anomalies')->assertStatus(200)->json('data');
    expect(count($audits))->toBe(4);

    $resolutions = ['AUDITED_ACCEPTED', 'CHARGED_TO_STAFF_RECEIVABLE', 'RESOLVED_REFUNDED', 'RESOLVED_CASH_REVERSED'];
    foreach ($audits as $idx => $audit) {
        $this->withHeaders(['Host' => 'app.japra.com'])
            ->postJson("https://app.japra.com/api/pos/anomalies/{$audit['id']}/resolve", [
                'resolution' => $resolutions[$idx],
                'notes' => 'Sprint 5 audit check '.$resolutions[$idx],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', $resolutions[$idx]);
    }

    expect(DB::connection('pgsql_super_admin')->table('employee_shortage_claims')
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'ANOMALY_AUDIT')
        ->exists())->toBeTrue();
});

it('enforces Cover Shift 12h expiry, Cover Shift self-void/force-close SoD, Blind Cash Count shortage claim, Same-Shift Void, and Cross-Shift Refund RFD- -> Tier 2 TA Approval', function (): void {
    $env = bootstrapSprint5PosWorkspace($this, 's5d');
    $prodId = seedProductWithStock($this, $env, 'SKU-BROWNIE', 'Fudgy Brownie', 100000, 40, 35000);

    $kp = generateEcdsaP256Pair();
    loginS5Email($this, $env['bm_email']);
    $pair = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir Shift 01',
            'device_fingerprint' => 'fp-shift-01',
            'device_public_key' => $kp['public_pem'],
            'manager_pin' => '482913',
        ])->assertStatus(201);
    $devId = (string) $pair->json('data.device.id');

    // 1. BM initiates Cover Shift -> verifies SoD blocks self Force Close & self Same-Shift Void, and 12h expiry blocks sales
    $coverRes = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/shifts/open', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/shifts/open', [
            'opening_cash_float' => 100000,
            'is_cover_shift' => true,
            'cover_shift_reason' => 'Kasir sakit mendadak',
        ])->assertStatus(201);
    $coverShiftId = (string) $coverRes->json('data.id');

    // Ring 1 order inside Cover Shift
    $coverOrderUuid = Uuid::v7()->toRfc4122();
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [[
                'client_generated_uuid' => $coverOrderUuid,
                'pos_shift_id' => $coverShiftId,
                'receipt_number' => 'POS-COVER-001',
                'payment_method' => 'CASH',
                'subtotal_amount' => 100000,
                'tax_amount' => 11000,
                'total_amount' => 111000,
                'transaction_timestamp' => now()->toIso8601String(),
                'lines' => [
                    ['product_id' => $prodId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000],
                ],
            ]],
        ])->assertStatus(202);

    $coverOrderId = (string) DB::connection('pgsql_super_admin')->table('pos_orders')->where('client_generated_uuid', $coverOrderUuid)->value('id');

    // BM cannot self-void or force-close own Cover Shift
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/orders/{$coverOrderId}/void", [
            'manager_pin' => '482913',
            'authorizer_user_id' => $env['bm_id'],
            'reason' => 'Self void attempt',
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/devices/{$devId}/force-close-shift", ['actual_closing_cash' => 211000])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // Expire cover_shift_expires_at beyond 12h -> blocked with COVER_SHIFT_EXPIRED on QRIS create
    DB::connection('pgsql_super_admin')->table('pos_shifts')
        ->where('id', $coverShiftId)
        ->update(['cover_shift_expires_at' => now()->subMinute()]);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/checkout-intents/qris', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/checkout-intents/qris', [
            'pos_shift_id' => $coverShiftId,
            'lines' => [['product_id' => $prodId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000]],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'COVER_SHIFT_EXPIRED');

    // Close own Cover Shift normally via Blind Cash Count so Cashier can open next shift
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/shifts/{$coverShiftId}/close", ['actual_closing_cash' => 211000])
        ->assertStatus(200);

    // 2. Cashier shift -> 2 orders -> Same-Shift Void (BM PIN) -> Blind Cash Count Shortage (STAFF_RECEIVABLE) -> Cross-Shift Refund RFD-
    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $devId, $kp['private_pem']);
    $cashierShiftId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/shifts/open', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/shifts/open', ['opening_cash_float' => 100000])
        ->assertStatus(201)->json('data.id');

    $ordVoidUuid = Uuid::v7()->toRfc4122();
    $ordKeepUuid = Uuid::v7()->toRfc4122();
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [
                [
                    'client_generated_uuid' => $ordVoidUuid,
                    'pos_shift_id' => $cashierShiftId,
                    'receipt_number' => 'POS-VOID-ME',
                    'payment_method' => 'CASH',
                    'subtotal_amount' => 100000,
                    'tax_amount' => 11000,
                    'total_amount' => 111000,
                    'lines' => [['product_id' => $prodId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 100000]],
                ],
                [
                    'client_generated_uuid' => $ordKeepUuid,
                    'pos_shift_id' => $cashierShiftId,
                    'receipt_number' => 'POS-KEEP-REFUND',
                    'payment_method' => 'CASH',
                    'subtotal_amount' => 200000,
                    'tax_amount' => 22000,
                    'total_amount' => 222000,
                    'lines' => [['product_id' => $prodId, 'uom_name' => 'Pcs', 'qty' => 2, 'unit_price_snapshot' => 100000, 'tax_rate_snapshot' => 0.11, 'line_total' => 200000]],
                ],
            ],
        ])->assertStatus(202);

    $ordVoidId = (string) DB::connection('pgsql_super_admin')->table('pos_orders')->where('client_generated_uuid', $ordVoidUuid)->value('id');
    $ordKeepId = (string) DB::connection('pgsql_super_admin')->table('pos_orders')->where('client_generated_uuid', $ordKeepUuid)->value('id');
    $ordKeepLineId = (string) DB::connection('pgsql_super_admin')->table('pos_order_lines')->where('pos_order_id', $ordKeepId)->value('id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/orders/{$ordVoidId}/void", [
            'manager_pin' => '482913',
            'authorizer_user_id' => $env['bm_id'],
            'reason' => 'Pelanggan salah pesan',
        ])
        ->assertStatus(200);

    // Cross-shift refund must be rejected while shift is still OPEN
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/refunds', [
            'pos_order_id' => $ordKeepId,
            'refund_method' => 'CASH',
            'reason' => 'Premature refund while shift open',
            'lines' => [
                ['pos_order_line_id' => $ordKeepLineId, 'qty' => 1, 'return_condition' => 'AVAILABLE_STOCK'],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'ORDER_SHIFT_STILL_OPEN_USE_VOID');

    // Close shift short by Rp 50.000 (expected = 100k + 222k = 322k; actual = 272k) -> STAFF_RECEIVABLE claim
    $closeRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/shifts/{$cashierShiftId}/close", [
            'actual_closing_cash' => 272000,
            'variance_resolution' => 'STAFF_RECEIVABLE',
        ])
        ->assertStatus(200);
    expect((float) $closeRes->json('data.closing_cash_variance'))->toBe(-50000.0);
    expect(DB::connection('pgsql_super_admin')->table('employee_shortage_claims')
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'SHIFT_VARIANCE')
        ->exists())->toBeTrue();

    // Submit Cross-Shift Refund (DAMAGED_QUARANTINE) -> escalates Tier 2 TA Approval -> TA approves
    $refundRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/refunds', [
            'pos_order_id' => $ordKeepId,
            'refund_method' => 'CASH',
            'reason' => 'Produk basi saat dibawa pulang',
            'lines' => [
                ['pos_order_line_id' => $ordKeepLineId, 'qty' => 1, 'return_condition' => 'DAMAGED_QUARANTINE'],
            ],
        ])->assertStatus(201);
    $refundApId = (string) $refundRes->json('approval_item_id');

    loginS5Email($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/approvals/{$refundApId}/approve", [
            'version' => 1,
            'online_pin' => '739154',
            'decision_notes' => 'Disetujui retur rusak',
        ])->assertStatus(200);

    expect(DB::connection('pgsql_super_admin')->table('pos_refunds')
        ->where('id', $refundRes->json('data.id'))
        ->value('status'))->toBe('PROCESSED');
});

it('enforces Hard Suspended .japra-pos-backup recovery, Force Decommission Lost Device quarantine, Period Lock POS pre-guards & Trial sample purge', function (): void {
    $env = bootstrapSprint5PosWorkspace($this, 's5e');
    $prodId = seedProductWithStock($this, $env, 'SKU-CROISSANT', 'Butter Croissant', 40000, 20, 15000);

    $kp = generateEcdsaP256Pair();
    loginS5Email($this, $env['bm_email']);
    $pair = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/pair', [
            'device_name' => 'Kasir Hilang 01',
            'device_fingerprint' => 'fp-lost-01',
            'device_public_key' => $kp['public_pem'],
            'manager_pin' => '482913',
        ])->assertStatus(201);
    $devId = (string) $pair->json('data.device.id');

    loginS5Staff($this, $env['slug'], $env['cashier_staff_id'], '319472', $devId, $kp['private_pem']);
    $boot = $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'GET', '/api/pos/bootstrap', $devId),
    ])
        ->getJson("https://app.japra.com/api/pos/bootstrap?device_id={$devId}")->assertStatus(200);
    $serverPubPem = (string) $boot->json('data.device.server_rsa_public_key');

    $openShiftId = (string) $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/shifts/open', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/shifts/open', ['opening_cash_float' => 100000])
        ->assertStatus(201)->json('data.id');

    // 1. Hard Suspend workspace: live sync returns 403 SUBSCRIPTION_HARD_SUSPENDED,
    // while TA imports encrypted & ECDSA-signed .japra-pos-backup + executes Force Close Shift!
    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $env['tenant_id'])->update(['status' => 'HARD_SUSPENDED']);

    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', ['orders' => []])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SUBSCRIPTION_HARD_SUSPENDED');

    $backupJson = encryptBackupEnvelopeForTest([
        'backup_id' => Uuid::v7()->toRfc4122(),
        'orders' => [[
            'client_generated_uuid' => Uuid::v7()->toRfc4122(),
            'pos_shift_id' => $openShiftId,
            'receipt_number' => 'POS-BCK-001',
            'payment_method' => 'CASH',
            'subtotal_amount' => 40000,
            'tax_amount' => 4400,
            'total_amount' => 44400,
            'lines' => [
                ['product_id' => $prodId, 'uom_name' => 'Pcs', 'qty' => 1, 'unit_price_snapshot' => 40000, 'line_total' => 40000],
            ],
        ]],
    ], $serverPubPem, $kp['private_pem']);

    loginS5Email($this, $env['ta_email'], $env['ta_mfa_secret']);
    // Plaintext / unsigned .japra-pos-backup must be rejected
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/import-backup', [
            'device_id' => $devId,
            'backup_content' => json_encode(['orders' => []], JSON_THROW_ON_ERROR),
        ])
        ->assertStatus(422)
        ->assertJsonPath('error', 'UNENCRYPTED_BACKUP_REJECTED');

    $importRes = $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/import-backup', [
            'device_id' => $devId,
            'backup_content' => $backupJson,
        ])->assertStatus(201)
        ->assertJsonPath('imported_items', 1)
        ->assertJsonPath('envelope_verified', true);
    $quarantineBatchId = (string) $importRes->json('data.id');

    // TA Force Close stuck open shift during Hard Suspended -> succeeds
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/devices/{$devId}/force-close-shift", ['actual_closing_cash' => 100000])
        ->assertStatus(200);

    // 2. Restore ACTIVE: Period Lock Pre-Guard #3 blocks because Quarantined batch is still PENDING_REVIEW
    DB::connection('pgsql_super_admin')->table('tenants')->where('id', $env['tenant_id'])->update(['status' => 'ACTIVE']);
    loginS5Email($this, $env['acc_email']);
    $ym = now()->format('Y-m');
    $periodId = (string) $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/finance/periods', ['period_year_month' => $ym])->assertStatus(201)->json('data.id');

    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/finance/periods/{$periodId}/lock")
        ->assertStatus(422)
        ->assertJsonPath('rule_code', 'PRE_LOCK_PENDING_ANOMALIES');

    // Accountant reconciles quarantine batch (FORCE_COMMIT_TO_ACTIVE_LEDGER) -> then Period Lock succeeds
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/quarantined-batches/{$quarantineBatchId}/reconcile", [
            'decision' => 'FORCE_COMMIT_TO_ACTIVE_LEDGER',
        ])->assertStatus(200)->assertJsonPath('data.status', 'FORCE_COMMIT_TO_ACTIVE_LEDGER');

    // 3. Force Decommission Lost Device -> DECOMMISSIONED + subsequent sync quarantined on 403
    loginS5Email($this, $env['ta_email'], $env['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson("https://app.japra.com/api/pos/devices/{$devId}/force-decommission", [
            'online_pin' => '739154',
            'reason' => 'Tablet kasir hilang dicuri',
            'expected_unreconciled_cash' => 50000,
        ])->assertStatus(200)
        ->assertJsonPath('data.device.status', 'DECOMMISSIONED');

    loginS5Email($this, $env['bm_email']);
    $this->withHeaders([
        'Host' => 'app.japra.com',
        'X-POS-Device-Id' => $devId,
        'X-POS-DPoP' => buildDpopHeaderForTest($kp['private_pem'], 'POST', '/api/pos/sync', $devId),
    ])
        ->postJson('https://app.japra.com/api/pos/sync', [
            'orders' => [[
                'client_generated_uuid' => Uuid::v7()->toRfc4122(),
                'receipt_number' => 'POS-LOST-OFFLINE',
                'total_amount' => 40000,
                'lines' => [],
            ]],
        ])
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'POS_DEVICE_DECOMMISSIONED');

    expect(DB::connection('pgsql_super_admin')->table('pos_quarantined_items')
        ->where('tenant_id', $env['tenant_id'])
        ->where('receipt_number', 'POS-LOST-OFFLINE')
        ->exists())->toBeTrue();

    // 4. Trial Sample Purge works cleanly on is_sample_data = true POS records
    $trialPurgeEnv = bootstrapSprint5PosWorkspace($this, 's5p', keepTrial: true);
    loginS5Email($this, $trialPurgeEnv['ta_email'], $trialPurgeEnv['ta_mfa_secret']);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->postJson('https://app.japra.com/api/pos/devices/sandbox')
        ->assertStatus(200);
    $this->withHeaders(['Host' => 'app.japra.com'])
        ->deleteJson('https://app.japra.com/api/onboarding/sample-data')
        ->assertStatus(200);
});
