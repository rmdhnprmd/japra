<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\Uid\Uuid;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function seedSubBatch3DWorkspace(string $prefix = 's3d'): array
{
    $tenantId = RlsAndSodTestHarness::uuid7();
    $buId = RlsAndSodTestHarness::uuid7();
    $branchId = RlsAndSodTestHarness::uuid7();
    $taId = RlsAndSodTestHarness::uuid7();
    $bmId = RlsAndSodTestHarness::uuid7();
    $accId = RlsAndSodTestHarness::uuid7();
    $acc2Id = RlsAndSodTestHarness::uuid7();
    $salesId = RlsAndSodTestHarness::uuid7();
    $cashierId = RlsAndSodTestHarness::uuid7();
    $customerId = RlsAndSodTestHarness::uuid7();
    $prodId = RlsAndSodTestHarness::uuid7();

    $taEmail = "{$prefix}-ta@japra.test";
    $bmEmail = "{$prefix}-bm@japra.test";
    $accEmail = "{$prefix}-acc@japra.test";
    $acc2Email = "{$prefix}-acc2@japra.test";
    $salesEmail = "{$prefix}-sales@japra.test";

    DB::connection('pgsql_super_admin')->table('tenants')->insert([
        'id' => $tenantId,
        'legal_name' => "PT {$prefix} Retail Nusantara",
        'display_name' => "{$prefix} Retail",
        'slug' => "{$prefix}-retail",
        'entity_type' => 'PT',
        'sod_profile' => 'STRICT',
        'subscription_tier' => 'BUSINESS',
        'status' => 'ACTIVE',
    ]);

    DB::connection('pgsql_super_admin')->table('business_units')->insert([
        'id' => $buId,
        'tenant_id' => $tenantId,
        'name' => 'Retail Unit',
        'unit_type' => 'RETAIL',
    ]);

    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'code' => 'JKT1',
        'name' => 'Cabang Jakarta',
        'timezone' => 'Asia/Jakarta',
        'tax_scheme' => 'NONE',
        'service_charge_rate' => 0,
        'is_tax_inclusive' => false,
        'active_modules' => json_encode(['POS', 'CRM', 'SALES', 'FINANCE', 'INVENTORY'], JSON_THROW_ON_ERROR),
        'status' => 'ACTIVE',
    ]);

    $passwordHash = Hash::make('StrongPass123!');
    $roles = [
        ['code' => 'TENANT_ADMIN', 'name' => 'Tenant Admin'],
        ['code' => 'BRANCH_MANAGER', 'name' => 'Branch Manager'],
        ['code' => 'ACCOUNTANT', 'name' => 'Accountant'],
        ['code' => 'SALES_STAFF', 'name' => 'Sales Staff'],
        ['code' => 'CASHIER', 'name' => 'Cashier'],
    ];

    $roleIds = [];
    $permMap = DB::connection('pgsql_super_admin')->table('permissions')->pluck('id', 'code')->all();
    foreach ($roles as $r) {
        $rid = RlsAndSodTestHarness::uuid7();
        $roleIds[$r['code']] = $rid;
        DB::connection('pgsql_super_admin')->table('roles')->insert([
            'id' => $rid,
            'tenant_id' => $tenantId,
            'code' => $r['code'],
            'name' => $r['name'],
            'is_built_in' => true,
            'base_built_in_code' => $r['code'],
        ]);

        $permRows = [];
        foreach (\App\Services\Rbac\PermissionCatalog::defaultPermissionsForRole($r['code']) as $permCode) {
            if (isset($permMap[$permCode])) {
                $permRows[] = [
                    'role_id' => $rid,
                    'permission_id' => $permMap[$permCode],
                ];
            }
        }
        if ($permRows !== []) {
            DB::connection('pgsql_super_admin')->table('role_permission')->insertOrIgnore($permRows);
        }
    }

    $users = [
        [$taId, 'Tenant Admin', $taEmail, 'TA-01', 'TENANT_ADMIN'],
        [$bmId, 'Branch Manager', $bmEmail, 'BM-01', 'BRANCH_MANAGER'],
        [$accId, 'Accountant User', $accEmail, 'ACC-01', 'ACCOUNTANT'],
        [$acc2Id, 'Accountant Two', $acc2Email, 'ACC-02', 'ACCOUNTANT'],
        [$salesId, 'Sales Staff User', $salesEmail, 'SLS-01', 'SALES_STAFF'],
        [$cashierId, 'Kasir Satu', "{$prefix}-cashier@japra.test", 'CSH-01', 'CASHIER'],
    ];

    foreach ($users as [$uid, $name, $email, $staffId, $roleCode]) {
        DB::connection('pgsql_super_admin')->table('users')->insert([
            'id' => $uid,
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'full_name' => $name,
            'email' => $email,
            'staff_id' => $staffId,
            'password_hash' => $passwordHash,
            'status' => 'ACTIVE',
        ]);
        DB::connection('pgsql_super_admin')->table('role_user')->insert([
            'tenant_id' => $tenantId,
            'user_id' => $uid,
            'role_id' => $roleIds[$roleCode],
        ]);
    }

    DB::connection('pgsql_write')->transaction(function () use ($tenantId): void {
        DB::connection('pgsql_write')->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
        app(\App\Services\Accounting\SystemCoaCatalog::class)->ensureAllSystemAccounts($tenantId);
    });

    $coaCashId = (string) DB::connection('pgsql_super_admin')->table('chart_of_accounts')->where('tenant_id', $tenantId)->where('code', '1101')->value('id');
    $coaBankId = (string) DB::connection('pgsql_super_admin')->table('chart_of_accounts')->where('tenant_id', $tenantId)->where('code', '1102')->value('id');
    $coaMdrId = (string) DB::connection('pgsql_super_admin')->table('chart_of_accounts')->where('tenant_id', $tenantId)->where('code', '6101')->value('id');

    $coaEdcBcaId = RlsAndSodTestHarness::uuid7();
    $coaEdcMandiriId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('chart_of_accounts')->insert([
        [
            'id' => $coaEdcBcaId,
            'tenant_id' => $tenantId,
            'code' => '1104',
            'name' => 'Kliring EDC BCA',
            'account_type' => 'ASSET',
            'is_system_account' => false,
        ],
        [
            'id' => $coaEdcMandiriId,
            'tenant_id' => $tenantId,
            'code' => '1105',
            'name' => 'Kliring EDC Mandiri',
            'account_type' => 'ASSET',
            'is_system_account' => false,
        ],
    ]);

    $cashBankAccountId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('cash_bank_accounts')->insert([
        'id' => $cashBankAccountId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'coa_id' => $coaBankId,
        'name' => 'Bank BCA Operasional',
        'account_type' => 'BANK',
        'balance' => 0,
    ]);

    DB::connection('pgsql_super_admin')->table('customers')->insert([
        'id' => $customerId,
        'tenant_id' => $tenantId,
        'code' => 'CUST-001',
        'name' => 'Member Setia Budi',
        'phone_number' => '081234567890',
    ]);

    DB::connection('pgsql_super_admin')->table('products')->insert([
        'id' => $prodId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => 'SKU-3D-01',
        'name' => 'Kopi Arabika Premium',
        'base_uom' => 'Pcs',
        'default_sell_price' => 50000,
        'tax_rate' => 0,
        'is_stock_tracked' => true,
    ]);

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $prodId,
        'on_hand_qty' => 100,
        'committed_qty' => 0,
        'avg_unit_cost' => 20000,
    ]);

    // Pair POS Device directly with real ECDSA P-256 key
    $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
    $privPem = '';
    openssl_pkey_export($key, $privPem);
    $pubPem = (string) openssl_pkey_get_details($key)['key'];

    $deviceId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('pos_devices')->insert([
        'id' => $deviceId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'device_name' => 'POS-KASIR-01',
        'device_fingerprint' => 'fp-'.bin2hex(random_bytes(8)),
        'device_public_key' => $pubPem,
        'public_key_thumbprint' => hash('sha256', $pubPem),
        'eoek_hash' => Hash::make('ABCD1234EFGH5678'),
        'eoek_last4' => '5678',
        'status' => 'ACTIVE',
        'token_expires_at' => now()->addDays(30),
    ]);

    return [
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'ta_id' => $taId,
        'bm_id' => $bmId,
        'acc_id' => $accId,
        'acc2_id' => $acc2Id,
        'sales_id' => $salesId,
        'cashier_id' => $cashierId,
        'customer_id' => $customerId,
        'product_id' => $prodId,
        'device_id' => $deviceId,
        'priv_pem' => $privPem,
        'coa_cash_id' => $coaCashId,
        'coa_bank_id' => $coaBankId,
        'coa_mdr_id' => $coaMdrId,
        'coa_edc_bca_id' => $coaEdcBcaId,
        'coa_edc_mandiri_id' => $coaEdcMandiriId,
        'cash_bank_account_id' => $cashBankAccountId,
        'ta_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($taId)->createToken('ta')->plainTextToken,
        'bm_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($bmId)->createToken('bm')->plainTextToken,
        'acc_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($accId)->createToken('acc')->plainTextToken,
        'acc2_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($acc2Id)->createToken('acc2')->plainTextToken,
        'sales_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($salesId)->createToken('sales')->plainTextToken,
        'cashier_token' => \App\Models\User::on('pgsql_super_admin')->findOrFail($cashierId)->createToken('cashier')->plainTextToken,
    ];
}

function dpop3d(string $privPem, string $method, string $path, string $deviceId): string
{
    $ts = time();
    $cleanPath = str_starts_with($path, '/') ? $path : '/'.$path;
    $canonical = strtoupper($method).'|'.$cleanPath."|{$deviceId}|{$ts}";
    $sig = '';
    openssl_sign($canonical, $sig, $privPem, OPENSSL_ALGO_SHA256);

    return base64_encode(json_encode(['ts' => $ts, 'sig' => base64_encode($sig)], JSON_THROW_ON_ERROR));
}

it('executes POS payment channel mapping, split-tender online/offline GL routing, EDC details, and settlement reconciliation with SoD', function (): void {
    $env = seedSubBatch3DWorkspace('s3da');

    // 1. Accountant configures Payment Channels in /pos backoffice (L2-POSBO-01)
    $chCash = $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/pos/payment-channels', [
            'branch_id' => $env['branch_id'],
            'code' => 'CASH',
            'name' => 'Tunai Kasir',
            'payment_method' => 'CASH',
            'card_type' => 'CASH',
            'clearing_coa_id' => $env['coa_cash_id'],
            'mdr_rate_pct' => 0,
            'requires_edc_details' => false,
            'sort_order' => 1,
        ])->assertCreated()->json('data');

    $chBcaDebit = $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/pos/payment-channels', [
            'branch_id' => $env['branch_id'],
            'code' => 'EDC_BCA_DEBIT',
            'name' => 'EDC BCA Debit',
            'payment_method' => 'DEBIT_CARD',
            'card_type' => 'DEBIT',
            'clearing_coa_id' => $env['coa_edc_bca_id'],
            'settlement_coa_id' => $env['coa_bank_id'],
            'mdr_expense_coa_id' => $env['coa_mdr_id'],
            'mdr_rate_pct' => 0.15,
            'requires_edc_details' => true,
            'bank_name' => 'BCA',
            'terminal_tid' => 'TID-BCA-01',
            'sort_order' => 2,
        ])->assertCreated()->json('data');

    $chMandiriCredit = $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/pos/payment-channels', [
            'branch_id' => $env['branch_id'],
            'code' => 'EDC_MANDIRI_CREDIT',
            'name' => 'EDC Mandiri Kredit',
            'payment_method' => 'CREDIT_CARD',
            'card_type' => 'CREDIT',
            'clearing_coa_id' => $env['coa_edc_mandiri_id'],
            'settlement_coa_id' => $env['coa_bank_id'],
            'mdr_expense_coa_id' => $env['coa_mdr_id'],
            'mdr_rate_pct' => 2.00,
            'requires_edc_details' => true,
            'bank_name' => 'Mandiri',
            'terminal_tid' => 'TID-MDR-01',
            'sort_order' => 3,
        ])->assertCreated()->json('data');

    // 2. POS terminal bootstrap receives configured payment channels
    $bootstrapRes = $this->withToken($env['cashier_token'])
        ->withHeaders([
            'X-POS-Device-Id' => $env['device_id'],
            'X-POS-DPoP' => dpop3d($env['priv_pem'], 'GET', '/api/pos/bootstrap', $env['device_id']),
        ])
        ->getJson("/api/pos/bootstrap?device_id={$env['device_id']}")
        ->assertOk();

    expect($bootstrapRes->json('data.payment_channels'))->toHaveCount(3)
        ->and($bootstrapRes->json('data.payment_channels.1.code'))->toBe('EDC_BCA_DEBIT')
        ->and((float) $bootstrapRes->json('data.payment_channels.1.mdr_rate_pct'))->toBe(0.15);

    // 3. Cashier opens shift & syncs a Split-Tender order: Rp 50.000 CASH + Rp 100.000 EDC BCA Debit (Approval Code)
    $shiftClientUuid = RlsAndSodTestHarness::uuid7();
    $orderSplitUuid = RlsAndSodTestHarness::uuid7();
    $orderMandiriUuid = RlsAndSodTestHarness::uuid7();
    $missingApprovalUuid = RlsAndSodTestHarness::uuid7();

    $syncRes = $this->withToken($env['cashier_token'])
        ->withHeaders([
            'X-POS-Device-Id' => $env['device_id'],
            'X-POS-DPoP' => dpop3d($env['priv_pem'], 'POST', '/api/pos/sync', $env['device_id']),
        ])
        ->postJson('/api/pos/sync', [
            'batch_idempotency_key' => RlsAndSodTestHarness::uuid7(),
            'client_time_utc' => now()->toIso8601String(),
            'shifts' => [[
                'client_generated_uuid' => $shiftClientUuid,
                'shift_number' => 'SH-3D-01',
                'cashier_user_id' => $env['cashier_id'],
                'opening_cash_float' => 100000,
                'opened_at' => now()->subMinutes(20)->toIso8601String(),
                'status' => 'OPEN',
            ]],
            'orders' => [
                // Order A: Rp 150.000 Split (50k Cash + 100k EDC BCA Debit w/ Approval Code)
                [
                    'client_generated_uuid' => $orderSplitUuid,
                    'pos_shift_client_uuid' => $shiftClientUuid,
                    'receipt_number' => 'POS-3D-SPLIT-01',
                    'payment_method' => 'SPLIT',
                    'subtotal_amount' => 150000,
                    'total_amount' => 150000,
                    'transaction_timestamp' => now()->subMinutes(10)->toIso8601String(),
                    'payments' => [
                        [
                            'pos_payment_channel_id' => $chCash['id'],
                            'payment_method' => 'CASH',
                            'amount' => 50000,
                            'tendered_amount' => 50000,
                            'change_amount' => 0,
                        ],
                        [
                            'pos_payment_channel_id' => $chBcaDebit['id'],
                            'payment_method' => 'DEBIT_CARD',
                            'card_type' => 'DEBIT',
                            'amount' => 100000,
                            'approval_code' => 'APV987654',
                            'rrn' => '000123456789',
                            'last4' => '4321',
                        ],
                    ],
                    'lines' => [[
                        'product_id' => $env['product_id'],
                        'uom_name' => 'Pcs',
                        'qty' => 3,
                        'unit_price_snapshot' => 50000,
                        'line_total' => 150000,
                    ]],
                ],
                // Order B: Rp 200.000 EDC Mandiri Credit (2.00% MDR)
                [
                    'client_generated_uuid' => $orderMandiriUuid,
                    'pos_shift_client_uuid' => $shiftClientUuid,
                    'receipt_number' => 'POS-3D-MDR-02',
                    'payment_method' => 'CREDIT_CARD',
                    'subtotal_amount' => 200000,
                    'total_amount' => 200000,
                    'transaction_timestamp' => now()->subMinutes(5)->toIso8601String(),
                    'payments' => [[
                        'pos_payment_channel_id' => $chMandiriCredit['id'],
                        'payment_method' => 'CREDIT_CARD',
                        'card_type' => 'CREDIT',
                        'amount' => 200000,
                        'approval_code' => 'MDR555111',
                        'last4' => '8888',
                    ]],
                    'lines' => [[
                        'product_id' => $env['product_id'],
                        'uom_name' => 'Pcs',
                        'qty' => 4,
                        'unit_price_snapshot' => 50000,
                        'line_total' => 200000,
                    ]],
                ],
                // Order C: Missing approval_code on EDC channel requiring EDC details -> isolated FAILED item
                [
                    'client_generated_uuid' => $missingApprovalUuid,
                    'pos_shift_client_uuid' => $shiftClientUuid,
                    'receipt_number' => 'POS-3D-FAIL-03',
                    'payment_method' => 'DEBIT_CARD',
                    'subtotal_amount' => 50000,
                    'total_amount' => 50000,
                    'transaction_timestamp' => now()->subMinutes(2)->toIso8601String(),
                    'payments' => [[
                        'pos_payment_channel_id' => $chBcaDebit['id'],
                        'payment_method' => 'DEBIT_CARD',
                        'amount' => 50000,
                    ]],
                    'lines' => [[
                        'product_id' => $env['product_id'],
                        'uom_name' => 'Pcs',
                        'qty' => 1,
                        'unit_price_snapshot' => 50000,
                        'line_total' => 50000,
                    ]],
                ],
            ],
        ])
        ->assertStatus(202);

    // Check Order A committed with split payments and separate GL debit lines (1101 Cash + 1104 Clearing EDC BCA)
    $splitOrder = DB::connection('pgsql_super_admin')
        ->table('pos_orders')
        ->where('tenant_id', $env['tenant_id'])
        ->where('client_generated_uuid', $orderSplitUuid)
        ->first();
    expect($splitOrder)->not->toBeNull()
        ->and($splitOrder->payment_method)->toBe('SPLIT');

    $splitPayments = DB::connection('pgsql_super_admin')
        ->table('pos_order_payments')
        ->where('pos_order_id', $splitOrder->id)
        ->orderBy('payment_method')
        ->get();
    expect($splitPayments)->toHaveCount(2);

    $bcaPayment = $splitPayments->firstWhere('payment_method', 'DEBIT_CARD');
    expect($bcaPayment)->not->toBeNull()
        ->and((float) $bcaPayment->amount)->toBe(100000.0)
        ->and((float) $bcaPayment->mdr_amount)->toBe(150.0)
        ->and($bcaPayment->approval_code)->toBe('APV987654')
        ->and($bcaPayment->rrn)->toBe('000123456789')
        ->and($bcaPayment->last4)->toBe('4321');

    $jeLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $splitOrder->journal_entry_id)
        ->get(['c.code', 'l.debit', 'l.credit']);

    expect((float) $jeLines->firstWhere('code', '1101')->debit)->toBe(50000.0)
        ->and((float) $jeLines->firstWhere('code', '1104')->debit)->toBe(100000.0)
        ->and($jeLines->firstWhere('code', '1103'))->toBeNull() // NO hardcoded XENDIT_CLEARING!
        ->and((float) $jeLines->firstWhere('code', '4101')->credit)->toBe(150000.0);

    // Order C failed cleanly in pos_sync_failed_items
    expect(DB::connection('pgsql_super_admin')
        ->table('pos_sync_failed_items')
        ->where('tenant_id', $env['tenant_id'])
        ->where('client_generated_uuid', $missingApprovalUuid)
        ->where('error_code', 'EDC_APPROVAL_CODE_REQUIRED')
        ->exists())->toBeTrue();

    // 4. Shift Z-Report & Expected Closing Cash reflects only CASH leg (100k float + 50k cash = 150k) + channel_breakdown
    $shiftsRes = $this->withToken($env['bm_token'])
        ->getJson("/api/pos/shifts?branch_id={$env['branch_id']}")
        ->assertOk();
    $shiftRow = collect($shiftsRes->json('data'))->firstWhere('shift_number', 'SH-3D-01');
    expect((float) $shiftRow['expected_closing_cash'])->toBe(150000.0)
        ->and($shiftRow['channel_breakdown'])->toHaveCount(3);

    // 5. Settlement Reconciliation for EDC BCA Debit (100.000 gross -> 99.850 Bank + 150 MDR)
    $stlList = $this->withToken($env['acc_token'])
        ->getJson("/api/pos/settlement-batches?branch_id={$env['branch_id']}")
        ->assertOk();
    expect($stlList->json('meta.unsettled_summary'))->toHaveCount(2);

    $today = now('Asia/Jakarta')->toDateString();
    $batchCreate = $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/pos/settlement-batches', [
            'branch_id' => $env['branch_id'],
            'pos_payment_channel_id' => $chBcaDebit['id'],
            'period_from' => now()->subDay()->toDateString(),
            'period_to' => now()->addDay()->toDateString(),
            'settlement_date' => $today,
            'settlement_coa_id' => $env['coa_bank_id'],
            'settled_bank_amount' => 99850,
            'actual_mdr_amount' => 150,
            'bank_reference' => 'BCA-STL-001',
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'DRAFT')
        ->assertJsonPath('data.gross_zreport_amount', 100000);
    $batchId = (string) $batchCreate->json('data.id');

    // Anti-Self-Approval SoD: same accountant cannot post own batch
    $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/pos/settlement-batches/{$batchId}/post")
        ->assertStatus(403)
        ->assertJsonPath('rule_code', 'SOD_SELF_APPROVAL');

    // Independent Branch Manager posts settlement batch -> Dr 1102 Bank 99.850, Dr 6101 MDR 150, Cr 1104 EDC BCA 100.000
    $postRes = $this->withToken($env['bm_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson("/api/pos/settlement-batches/{$batchId}/post")
        ->assertOk()
        ->assertJsonPath('data.status', 'POSTED');

    $stlJournalId = (string) $postRes->json('data.journal_entry_id');
    $stlLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $stlJournalId)
        ->get(['c.code', 'l.debit', 'l.credit']);

    expect((float) $stlLines->firstWhere('code', '1102')->debit)->toBe(99850.0)
        ->and((float) $stlLines->firstWhere('code', '6101')->debit)->toBe(150.0)
        ->and((float) $stlLines->firstWhere('code', '1104')->credit)->toBe(100000.0);

    // Duplicate settlement attempt on same payments is rejected
    $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/pos/settlement-batches', [
            'branch_id' => $env['branch_id'],
            'pos_payment_channel_id' => $chBcaDebit['id'],
            'period_from' => now()->subDay()->toDateString(),
            'period_to' => now()->addDay()->toDateString(),
            'settled_bank_amount' => 100000,
        ])
        ->assertUnprocessable()
        ->assertJsonPath('error', 'NO_UNSETTLED_PAYMENTS');
});

it('integrates CRM voucher & loyalty earn/redeem idempotently on POS sync, B2B SalesInvoice/ArReceipt, and scheduled point expiry cron', function (): void {
    $env = seedSubBatch3DWorkspace('s3dcrm');

    // 1. Setup Loyalty Tier (1 pt / Rp 10.000, Rp 100/pt, expiry 30 days) & Voucher HEMAT20 (Rp 20.000 off)
    $this->withToken($env['bm_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/tiers', [
            'code' => 'SILVER',
            'name' => 'Silver Member',
            'min_lifetime_spend' => 0,
            'min_points' => 0,
            'earn_rate_per_10k' => 1,
            'point_value_idr' => 100,
            'points_expiry_days' => 30,
        ])->assertCreated();

    $this->withToken($env['bm_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/crm/vouchers', [
            'code' => 'HEMAT20',
            'name' => 'Potongan Rp 20.000',
            'discount_type' => 'FIXED_AMOUNT',
            'discount_value' => 20000,
            'min_order_amount' => 50000,
            'usage_limit_total' => 10,
            'usage_limit_per_customer' => 5,
        ])->assertCreated();

    // Seed initial 100 pts (Rp 10.000) for Member Setia Budi at T-40d (consumed in full by the two 50-pt redemptions)
    \Illuminate\Support\Carbon::setTestNow(now()->subDays(40));
    try {
        $this->withToken($env['bm_token'])
            ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
            ->postJson('/api/crm/loyalty/mutate', [
                'customer_id' => $env['customer_id'],
                'branch_id' => $env['branch_id'],
                'entry_type' => 'EARN',
                'points' => 100,
                'notes' => 'Initial member welcome points',
            ])->assertCreated()->assertJsonPath('account.points_balance', 100);
    } finally {
        \Illuminate\Support\Carbon::setTestNow();
    }

    // 2. POS Sync Order at T-35d (earns 12 pts expiring at T-5d): Gross Rp 150.000 - Voucher HEMAT20 (20.000) - 50 pts redeem (5.000) = Net Payable Rp 125.000
    // Paid split: Rp 50.000 Cash + Rp 75.000 Transfer
    $shiftUuid = RlsAndSodTestHarness::uuid7();
    $posOrderUuid = RlsAndSodTestHarness::uuid7();
    $batchKey = RlsAndSodTestHarness::uuid7();

    \Illuminate\Support\Carbon::setTestNow(now()->subDays(35));
    try {
        $posPayload = [
            'batch_idempotency_key' => $batchKey,
            'client_time_utc' => now()->toIso8601String(),
            'shifts' => [[
                'client_generated_uuid' => $shiftUuid,
                'shift_number' => 'SH-CRM-01',
                'cashier_user_id' => $env['cashier_id'],
                'opening_cash_float' => 50000,
                'opened_at' => now()->subMinutes(15)->toIso8601String(),
                'status' => 'OPEN',
            ]],
            'orders' => [[
                'client_generated_uuid' => $posOrderUuid,
                'pos_shift_client_uuid' => $shiftUuid,
                'receipt_number' => 'POS-CRM-01',
                'customer_id' => $env['customer_id'],
                'payment_method' => 'SPLIT',
                'voucher_code' => 'HEMAT20',
                'voucher_discount_amount' => 20000,
                'redeemed_points' => 50,
                'loyalty_redeem_amount' => 5000,
                'subtotal_amount' => 150000,
                'discount_amount' => 20000,
                'total_amount' => 125000,
                'transaction_timestamp' => now()->subMinutes(5)->toIso8601String(),
                'payments' => [
                    ['payment_method' => 'CASH', 'amount' => 50000],
                    ['payment_method' => 'TRANSFER', 'amount' => 75000],
                ],
                'lines' => [[
                    'product_id' => $env['product_id'],
                    'uom_name' => 'Pcs',
                    'qty' => 3,
                    'unit_price_snapshot' => 50000,
                    'line_total' => 150000,
                ]],
            ]],
        ];

        $this->withToken($env['cashier_token'])
            ->withHeaders([
                'X-POS-Device-Id' => $env['device_id'],
                'X-POS-DPoP' => dpop3d($env['priv_pem'], 'POST', '/api/pos/sync', $env['device_id']),
            ])
            ->postJson('/api/pos/sync', $posPayload)
            ->assertStatus(202);

        // Retry with a different batch_idempotency_key carrying the SAME order UUID -> must remain idempotent!
        $this->withToken($env['cashier_token'])
            ->withHeaders([
                'X-POS-Device-Id' => $env['device_id'],
                'X-POS-DPoP' => dpop3d($env['priv_pem'], 'POST', '/api/pos/sync', $env['device_id']),
            ])
            ->postJson('/api/pos/sync', array_merge($posPayload, ['batch_idempotency_key' => RlsAndSodTestHarness::uuid7()]))
            ->assertStatus(202);
    } finally {
        \Illuminate\Support\Carbon::setTestNow();
    }

    // Verify POS order CRM totals: earned floor(125000 / 10000) = 12 pts -> balance = 100 - 50 + 12 = 62
    $failedItems = DB::connection('pgsql_super_admin')
        ->table('pos_sync_failed_items')
        ->where('tenant_id', $env['tenant_id'])
        ->get()
        ->all();
    expect($failedItems)->toBeEmpty(json_encode($failedItems, JSON_UNESCAPED_SLASHES) ?: '');

    $posOrder = DB::connection('pgsql_super_admin')
        ->table('pos_orders')
        ->where('tenant_id', $env['tenant_id'])
        ->where('client_generated_uuid', $posOrderUuid)
        ->first();
    expect($posOrder)->not->toBeNull()
        ->and($posOrder->voucher_code)->toBe('HEMAT20')
        ->and((float) $posOrder->voucher_discount_amount)->toBe(20000.0)
        ->and((int) $posOrder->loyalty_points_redeemed)->toBe(50)
        ->and((float) $posOrder->loyalty_redeem_amount)->toBe(5000.0)
        ->and((int) $posOrder->loyalty_points_earned)->toBe(12)
        ->and((float) $posOrder->total_amount)->toBe(125000.0);

    expect((int) DB::connection('pgsql_super_admin')
        ->table('crm_voucher_redemptions')
        ->where('tenant_id', $env['tenant_id'])
        ->where('source_type', 'POS_ORDER')
        ->where('source_id', $posOrder->id)
        ->count())->toBe(1);

    $acctAfterPos = DB::connection('pgsql_super_admin')
        ->table('crm_loyalty_accounts')
        ->where('tenant_id', $env['tenant_id'])
        ->where('customer_id', $env['customer_id'])
        ->first();
    expect((int) $acctAfterPos->points_balance)->toBe(62);

    // 3. B2B Sales Invoice with Voucher HEMAT20 (20.000) & 50 Redeemed Points (5.000)
    // Gross Rp 520.000 -> Net AR = Rp 495.000
    $invRes = $this->withToken($env['acc_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/sales/invoices', [
            'branch_id' => $env['branch_id'],
            'customer_id' => $env['customer_id'],
            'due_date' => now()->addDays(14)->toDateString(),
            'voucher_code' => 'HEMAT20',
            'redeemed_points' => 50,
            'lines' => [[
                'product_id' => $env['product_id'],
                'description' => 'Order B2B Kopi',
                'qty' => 10.4,
                'unit_price' => 50000,
                'tax_rate' => 0,
            ]],
        ])
        ->assertCreated()
        ->assertJsonPath('data.status', 'ISSUED');

    $invId = (string) $invRes->json('data.id');
    expect((float) $invRes->json('data.total_amount'))->toBe(495000.0)
        ->and((int) $invRes->json('data.loyalty_points_redeemed'))->toBe(50);

    // Balance after B2B redeem: 62 - 50 = 12 pts
    expect((int) DB::connection('pgsql_super_admin')
        ->table('crm_loyalty_accounts')
        ->where('tenant_id', $env['tenant_id'])
        ->where('customer_id', $env['customer_id'])
        ->value('points_balance'))->toBe(12);

    // Second Accountant records full AR Receipt settlement for Rp 495.000 (SoD) -> Invoice becomes PAID & auto-earns floor(495000/10000) = 49 pts!
    $this->withToken($env['acc2_token'])
        ->withHeader('Idempotency-Key', RlsAndSodTestHarness::uuid7())
        ->postJson('/api/sales/receipts', [
            'branch_id' => $env['branch_id'],
            'customer_id' => $env['customer_id'],
            'cash_bank_account_id' => $env['cash_bank_account_id'],
            'payment_date' => now()->toDateString(),
            'transfer_reference' => 'TRF-B2B-3D-01',
            'received_amount' => 495000,
            'allocations' => [[
                'sales_invoice_id' => $invId,
                'amount' => 495000,
            ]],
        ])
        ->assertCreated();

    // Balance = 12 + 49 = 61 pts
    $acctAfterAr = DB::connection('pgsql_super_admin')
        ->table('crm_loyalty_accounts')
        ->where('tenant_id', $env['tenant_id'])
        ->where('customer_id', $env['customer_id'])
        ->first();
    expect((int) $acctAfterAr->points_balance)->toBe(61);

    // 4. Scheduled Point Expiry Cron (japra:crm:expire-loyalty-points)
    // Initial 100-pt EARN batch (T-40d) was fully consumed by the two 50-pt redeems under FIFO,
    // and POS 12-pt EARN batch (T-35d) already expired at T-5d -> ONLY those 12 pts expire!
    Artisan::call('japra:crm:expire-loyalty-points');
    // Second run must be idempotent
    Artisan::call('japra:crm:expire-loyalty-points');

    $acctAfterExpiry = DB::connection('pgsql_super_admin')
        ->table('crm_loyalty_accounts')
        ->where('tenant_id', $env['tenant_id'])
        ->where('customer_id', $env['customer_id'])
        ->first();
    expect((int) $acctAfterExpiry->points_balance)->toBe(49);

    $expireEntry = DB::connection('pgsql_super_admin')
        ->table('crm_loyalty_ledger')
        ->where('tenant_id', $env['tenant_id'])
        ->where('entry_type', 'EXPIRE')
        ->first();
    expect($expireEntry)->not->toBeNull()
        ->and((int) $expireEntry->points_delta)->toBe(-12)
        ->and((float) $expireEntry->monetary_value)->toBe(1200.0);

    $expLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines as l')
        ->join('chart_of_accounts as c', 'c.id', '=', 'l.coa_id')
        ->where('l.journal_entry_id', $expireEntry->journal_entry_id)
        ->get(['c.code', 'l.debit', 'l.credit']);
    expect((float) $expLines->firstWhere('code', '2118')->debit)->toBe(1200.0)
        ->and((float) $expLines->firstWhere('code', '4201')->credit)->toBe(1200.0);

    // 5. Append-only immutability on pos_order_payments & crm_loyalty_ledger under app_runtime
    $anyPaymentId = (string) DB::connection('pgsql_super_admin')
        ->table('pos_order_payments')
        ->where('tenant_id', $env['tenant_id'])
        ->value('id');

    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => RlsAndSodTestHarness::runAsRole('pgsql_write', $env['tenant_id'], fn ($conn) => $conn->table('pos_order_payments')->where('id', $anyPaymentId)->delete()),
        'permission denied',
    );
    RlsAndSodTestHarness::assertQueryFailsWith(
        fn () => RlsAndSodTestHarness::runAsRole('pgsql_write', $env['tenant_id'], fn ($conn) => $conn->table('crm_loyalty_ledger')->where('id', $expireEntry->id)->delete()),
        'permission denied',
    );
});
