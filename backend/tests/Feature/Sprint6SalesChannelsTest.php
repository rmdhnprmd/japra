<?php

declare(strict_types=1);

use App\Jobs\Channels\ProcessChannelWebhookJob;
use App\Jobs\Channels\PushChannelStockJob;
use App\Models\User;
use App\Services\Channels\ChannelAdapterRegistry;
use App\Services\Channels\ChannelTokenCipher;
use App\Services\Channels\FakeChannelAdapter;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Tests\Support\RlsAndSodTestHarness;

beforeEach(function (): void {
    if (! RlsAndSodTestHarness::isPostgresRlsReady()) {
        $this->markTestSkipped('PostgreSQL 9-role test DB (japra_erp_testing) is not bootstrapped yet.');
    }

    Artisan::call('migrate:fresh', ['--database' => 'pgsql_migrator', '--force' => true]);
    Cache::flush();
});

function seedTenantForChannels(string $slug, string $email, string $tier = 'BUSINESS', string $status = 'ACTIVE'): array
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
        'subscription_tier' => $tier,
        'status' => $status,
    ]);

    DB::connection('pgsql_super_admin')->table('business_units')->insert([
        'id' => $buId,
        'tenant_id' => $tenantId,
        'name' => 'Retail BU',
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
        'full_name' => 'Channel Admin',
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

    $productId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('products')->insert([
        'id' => $productId,
        'tenant_id' => $tenantId,
        'business_unit_id' => $buId,
        'sku' => 'SKU-COFFEE-01',
        'name' => 'Arabica Coffee 250g',
        'base_uom' => 'Pcs',
        'default_sell_price' => '75000.0000',
    ]);

    DB::connection('pgsql_super_admin')->table('branch_product_stocks')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'product_id' => $productId,
        'on_hand_qty' => '10.0000',
        'committed_qty' => '0.0000',
    ]);

    $user = User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('channels-test')->plainTextToken;

    $bmUserId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $bmUserId,
        'tenant_id' => $tenantId,
        'branch_id' => $branchId,
        'full_name' => 'Branch Manager HQ',
        'email' => 'bm.'.$email,
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);
    $bmRoleId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('roles')->insert([
        'id' => $bmRoleId,
        'tenant_id' => $tenantId,
        'code' => 'BRANCH_MANAGER',
        'name' => 'Branch Manager',
        'is_built_in' => true,
        'base_built_in_code' => 'BRANCH_MANAGER',
    ]);
    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'tenant_id' => $tenantId,
        'role_id' => $bmRoleId,
        'user_id' => $bmUserId,
    ]);
    $bmUser = User::on('pgsql_super_admin')->findOrFail($bmUserId);
    $bmToken = $bmUser->createToken('channels-bm-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'bu_id' => $buId,
        'branch_id' => $branchId,
        'user_id' => $userId,
        'bm_user_id' => $bmUserId,
        'product_id' => $productId,
        'headers' => ['Authorization' => "Bearer {$token}"],
        'bm_headers' => ['Authorization' => "Bearer {$bmToken}"],
    ];
}

it('enforces plan tier and SALES_CHANNELS entitlement gating for BASIC tenants', function (): void {
    $ctx = seedTenantForChannels('basic-chan', 'basic@chan.id', 'BASIC', 'ACTIVE');

    $blocked = $this->withHeaders($ctx['headers'])->getJson('/api/channels/overview');
    $blocked->assertForbidden()
        ->assertJsonPath('error', 'MODULE_NOT_IN_PLAN')
        ->assertJsonPath('module', 'SALES_CHANNELS');

    DB::connection('pgsql_super_admin')->table('platform_modules')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'code' => 'SALES_CHANNELS',
        'name' => 'Sales Channels (Omnichannel Sync)',
        'category' => 'CORE_ADDON',
        'monthly_price' => '299000.0000',
        'is_active' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    DB::connection('pgsql_super_admin')->table('tenant_module_entitlements')->insert([
        'id' => RlsAndSodTestHarness::uuid7(),
        'tenant_id' => $ctx['tenant_id'],
        'module_code' => 'SALES_CHANNELS',
        'is_enabled' => true,
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    $allowed = $this->withHeaders($ctx['headers'])->getJson('/api/channels/overview');
    $allowed->assertOk()
        ->assertJsonPath('summary.connected_count', 0);
});

it('handles Shopee OAuth encryption, SKU mapping, HMAC webhooks, atomic stock reservation, OOS conflict, cancellation, settlement journal, and safety buffer push', function (): void {
    $ctx = seedTenantForChannels('biz-chan', 'biz@chan.id', 'BUSINESS', 'ACTIVE');

    $fakeShopee = new FakeChannelAdapter('SHOPEE');
    app(ChannelAdapterRegistry::class)->register($fakeShopee);
    $secret = (string) config('services.channels.shopee.webhook_secret');

    // 1. Create Shopee connection with buffer_qty = 2 (as Branch Manager)
    $connRes = $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/connections', [
        'branch_id' => $ctx['branch_id'],
        'provider' => 'SHOPEE',
        'external_shop_id' => 'SHOPEE-SHOP-991',
        'shop_name' => 'Japra Official Shopee',
        'access_token' => 'live_secret_access_token_xyz',
        'refresh_token' => 'live_secret_refresh_token_abc',
        'buffer_qty' => 2,
    ]);

    $connRes->assertCreated()
        ->assertJsonPath('connection.provider', 'SHOPEE')
        ->assertJsonPath('connection.buffer_qty', 2);
    $connectionId = (string) $connRes->json('connection.id');

    $rawEncrypted = DB::connection('pgsql_super_admin')
        ->table('sales_channel_connections')
        ->where('id', $connectionId)
        ->value('encrypted_tokens');
    expect((string) $rawEncrypted)->not->toContain('live_secret_access_token_xyz');

    // 2. Map SKU and verify PushChannelStockJob publishes MAX(0, 10 - 2) = 8
    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connectionId,
        'external_sku_id' => 'SHP-COFFEE-250',
        'product_id' => $ctx['product_id'],
    ])->assertCreated();

    expect($fakeShopee->pushedUpdates)->not->toBeEmpty();
    expect($fakeShopee->pushedUpdates[0]['pushed_qty'])->toBe(8);

    // 3. Reject invalid HMAC signature
    $this->postJson('/api/webhooks/channels/shopee', [
        'event_id' => 'evt-bad-sig',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-SHOP-991',
    ], ['X-Shopee-Signature' => 'invalid-signature'])->assertUnauthorized();

    $sendSigned = function (array $payload) use ($secret) {
        $raw = json_encode($payload, JSON_THROW_ON_ERROR);
        $sig = hash_hmac('sha256', $raw, $secret);

        return $this->call(
            'POST',
            '/api/webhooks/channels/shopee',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_SHOPEE_SIGNATURE' => $sig,
            ],
            $raw,
        );
    };

    // 4. Valid ORDER_PAID webhook (qty 3) -> ORDER_SYNCED & committed_qty = 3
    $sendSigned([
        'event_id' => 'evt-order-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-SHOP-991',
        'data' => [
            'external_order_id' => 'SHP-ORD-1001',
            'gross_amount' => 225000,
            'marketplace_fee_amount' => 22500,
            'net_settlement_amount' => 202500,
            'items' => [
                ['external_sku_id' => 'SHP-COFFEE-250', 'qty' => 3],
            ],
        ],
    ])->assertOk()->assertJsonPath('status', 'accepted');

    $stockAfterOrder = DB::connection('pgsql_super_admin')
        ->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('product_id', $ctx['product_id'])
        ->first();
    expect((float) $stockAfterOrder->committed_qty)->toBe(3.0);

    // Explicitly invoke PushChannelStockJob without debounce to verify updated publishable qty MAX(0, 7 - 2) = 5
    $pushJob = new PushChannelStockJob($ctx['tenant_id'], $ctx['branch_id'], $ctx['product_id'], false);
    app()->call([$pushJob, 'handle']);
    expect(end($fakeShopee->pushedUpdates)['pushed_qty'])->toBe(5);

    // 5. Unmapped SKU webhook -> UNMAPPED_SKU_HOLD
    $sendSigned([
        'event_id' => 'evt-unmapped-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-SHOP-991',
        'data' => [
            'external_order_id' => 'SHP-ORD-UNMAPPED',
            'gross_amount' => 75000,
            'items' => [
                ['external_sku_id' => 'SHP-UNKNOWN-SKU', 'qty' => 1],
            ],
        ],
    ])->assertOk();

    $unmappedOrder = DB::connection('pgsql_super_admin')
        ->table('sales_channel_orders')
        ->where('external_order_id', 'SHP-ORD-UNMAPPED')
        ->first();
    expect($unmappedOrder->status)->toBe('UNMAPPED_SKU_HOLD');

    // Map the SKU and resolve the hold order -> ORDER_SYNCED (committed_qty becomes 4)
    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connectionId,
        'external_sku_id' => 'SHP-UNKNOWN-SKU',
        'product_id' => $ctx['product_id'],
    ])->assertCreated();

    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))
        ->postJson("/api/channels/orders/{$unmappedOrder->id}/resolve-mapping")
        ->assertOk()
        ->assertJsonPath('status', 'ORDER_SYNCED');

    // 6. Out-of-stock webhook (available is 6, requests 20) -> OUT_OF_STOCK_CONFLICT
    $sendSigned([
        'event_id' => 'evt-oos-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-SHOP-991',
        'data' => [
            'external_order_id' => 'SHP-ORD-OOS',
            'gross_amount' => 1500000,
            'items' => [
                ['external_sku_id' => 'SHP-COFFEE-250', 'qty' => 20],
            ],
        ],
    ])->assertOk();

    $oosOrder = DB::connection('pgsql_super_admin')
        ->table('sales_channel_orders')
        ->where('external_order_id', 'SHP-ORD-OOS')
        ->first();
    expect($oosOrder->status)->toBe('OUT_OF_STOCK_CONFLICT');

    // 7. Cancel SHP-ORD-UNMAPPED (qty 1) -> releases committed_qty back to 3
    $sendSigned([
        'event_id' => 'evt-cancel-1',
        'event_type' => 'ORDER_CANCELLED',
        'shop_id' => 'SHOPEE-SHOP-991',
        'data' => [
            'external_order_id' => 'SHP-ORD-UNMAPPED',
        ],
    ])->assertOk();

    $stockAfterCancel = DB::connection('pgsql_super_admin')
        ->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('product_id', $ctx['product_id'])
        ->first();
    expect((float) $stockAfterCancel->committed_qty)->toBe(3.0);

    // 8. Payout settlement webhook -> posts balanced journal (Debit 1103 + Debit 6101 = Credit 1120)
    $sendSigned([
        'event_id' => 'evt-settle-1',
        'event_type' => 'PAYOUT_SETTLED',
        'shop_id' => 'SHOPEE-SHOP-991',
        'data' => [
            'external_order_id' => 'SHP-ORD-1001',
            'settlement_id' => 'STL-SHP-2026-01',
            'gross_amount' => 225000,
            'marketplace_fee_amount' => 22500,
            'net_settlement_amount' => 202500,
        ],
    ])->assertOk();

    $settledOrder = DB::connection('pgsql_super_admin')
        ->table('sales_channel_orders')
        ->where('external_order_id', 'SHP-ORD-1001')
        ->first();
    expect($settledOrder->status)->toBe('PAYOUT_SETTLED')
        ->and($settledOrder->journal_entry_id)->not->toBeNull();

    $journalLines = DB::connection('pgsql_super_admin')
        ->table('journal_entry_lines')
        ->where('journal_entry_id', $settledOrder->journal_entry_id)
        ->get();
    $totalDebit = $journalLines->sum(static fn ($l): float => (float) $l->debit);
    $totalCredit = $journalLines->sum(static fn ($l): float => (float) $l->credit);
    expect($totalDebit)->toBe(225000.0)
        ->and($totalCredit)->toBe(225000.0);

    // 9. Overview endpoint returns structured counts and never leaks encrypted_tokens
    $overview = $this->withHeaders($ctx['headers'])->getJson('/api/channels/overview');
    $overview->assertOk()
        ->assertJsonPath('summary.connected_count', 1)
        ->assertJsonPath('summary.oos_conflict_orders', 1)
        ->assertJsonPath('summary.settled_orders', 1);
    expect(array_key_exists('encrypted_tokens', $overview->json('connections.0')))->toBeFalse();

    // 10. Audit trail recorded for channel mutations (S-01)
    $auditEvents = DB::connection('pgsql_super_admin')
        ->table('activity_logs')
        ->where('tenant_id', $ctx['tenant_id'])
        ->pluck('event_type')
        ->all();
    expect($auditEvents)->toContain('SALES_CHANNEL_CONNECTION_CREATED')
        ->and($auditEvents)->toContain('SALES_CHANNEL_SKU_MAPPING_UPSERTED')
        ->and($auditEvents)->toContain('SALES_CHANNEL_ORDER_MAPPING_RESOLVED');
});

it('enforces RBAC, branch isolation, UUID route constraints, idempotency, UoM conversion, and cipher fail-closed on channels (W2.1)', function (): void {
    $ctx = seedTenantForChannels('sec-chan', 'sec@chan.id', 'BUSINESS', 'ACTIVE');

    // Second branch + Branch Manager B + Warehouse Staff on Branch A
    $branchBId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('branches')->insert([
        'id' => $branchBId,
        'tenant_id' => $ctx['tenant_id'],
        'business_unit_id' => $ctx['bu_id'],
        'code' => 'BDG',
        'name' => 'Bandung Branch',
        'status' => 'ACTIVE',
    ]);

    $whsUserId = RlsAndSodTestHarness::uuid7();
    $whsRoleId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $whsUserId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'full_name' => 'Warehouse Staff',
        'email' => 'whs@chan.id',
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);
    DB::connection('pgsql_super_admin')->table('roles')->insert([
        'id' => $whsRoleId,
        'tenant_id' => $ctx['tenant_id'],
        'code' => 'WAREHOUSE_STAFF',
        'name' => 'Warehouse Staff',
        'is_built_in' => true,
        'base_built_in_code' => 'WAREHOUSE_STAFF',
    ]);
    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'tenant_id' => $ctx['tenant_id'],
        'role_id' => $whsRoleId,
        'user_id' => $whsUserId,
    ]);
    $whsToken = User::on('pgsql_super_admin')->findOrFail($whsUserId)->createToken('whs')->plainTextToken;
    $whsHeaders = ['Authorization' => "Bearer {$whsToken}"];

    $bmBUserId = RlsAndSodTestHarness::uuid7();
    $bmRoleId = DB::connection('pgsql_super_admin')
        ->table('roles')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('code', 'BRANCH_MANAGER')
        ->value('id');
    DB::connection('pgsql_super_admin')->table('users')->insert([
        'id' => $bmBUserId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $branchBId,
        'full_name' => 'Branch Manager BDG',
        'email' => 'bmb@chan.id',
        'password_hash' => Hash::make('AdminPass#2026!'),
        'status' => 'ACTIVE',
    ]);
    DB::connection('pgsql_super_admin')->table('role_user')->insert([
        'tenant_id' => $ctx['tenant_id'],
        'role_id' => $bmRoleId,
        'user_id' => $bmBUserId,
    ]);
    $bmBToken = User::on('pgsql_super_admin')->findOrFail($bmBUserId)->createToken('bmb')->plainTextToken;
    $bmBHeaders = ['Authorization' => "Bearer {$bmBToken}"];

    // S-01: WAREHOUSE_STAFF blocked from overview, orders, and mutations
    $this->withHeaders($whsHeaders)->getJson('/api/channels/overview')
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');
    $this->withHeaders($whsHeaders)->getJson('/api/channels/orders')
        ->assertForbidden()
        ->assertJsonPath('error', 'INSUFFICIENT_PERMISSION');

    // S-01: Tenant Admin in STRICT mode blocked from operational mutations
    $this->withHeaders(array_merge($ctx['headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/connections', [
        'branch_id' => $ctx['branch_id'],
        'provider' => 'SHOPEE',
        'external_shop_id' => 'TA-BLOCKED',
        'access_token' => 'tok',
    ])->assertForbidden();

    // B-06: Non-UUID route parameters return 404 (not 500)
    $this->withHeaders($ctx['bm_headers'])
        ->patchJson('/api/channels/connections/not-a-uuid', ['buffer_qty' => 1])
        ->assertNotFound();
    $this->withHeaders(array_merge($ctx['bm_headers'], ['Idempotency-Key' => RlsAndSodTestHarness::uuid7()]))
        ->postJson('/api/channels/orders/not-a-uuid/resolve-mapping')
        ->assertNotFound();

    // Create Branch A connection as BM-A
    $connId = (string) $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/connections', [
        'branch_id' => $ctx['branch_id'],
        'provider' => 'TOKOPEDIA',
        'external_shop_id' => 'TOKPED-HQ-1',
        'access_token' => 'tok_hq',
    ])->assertCreated()->json('connection.id');

    // S-01: Cross-branch BM-B cannot see Branch A connection or mutate it
    $this->withHeaders($bmBHeaders)->getJson('/api/channels/overview')
        ->assertOk()
        ->assertJsonPath('summary.connected_count', 0)
        ->assertJsonCount(0, 'connections');
    $this->withHeaders($bmBHeaders)->patchJson("/api/channels/connections/{$connId}", ['buffer_qty' => 5])
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    // B-23 + S-03: resolveUnmappedOrder respects product_uoms.conversion_to_base (2 BOX × 3 PCS = 6 PCS)
    // and idempotent middleware replays duplicate Idempotency-Key without double-reserving
    $uomId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('product_uoms')->insert([
        'id' => $uomId,
        'tenant_id' => $ctx['tenant_id'],
        'product_id' => $ctx['product_id'],
        'uom_name' => 'Box',
        'conversion_to_base' => '3.0000',
    ]);

    $skuMapKey = RlsAndSodTestHarness::uuid7();
    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => $skuMapKey,
    ]))->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connId,
        'external_sku_id' => 'TOKPED-BOX-1',
        'product_id' => $ctx['product_id'],
        'product_uom_id' => $uomId,
    ])->assertCreated();

    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => $skuMapKey,
    ]))->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connId,
        'external_sku_id' => 'TOKPED-BOX-1',
        'product_id' => $ctx['product_id'],
        'product_uom_id' => $uomId,
    ])->assertCreated()->assertHeader('X-Idempotency-Replay', 'true');

    $holdOrderId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('sales_channel_orders')->insert([
        'id' => $holdOrderId,
        'tenant_id' => $ctx['tenant_id'],
        'branch_id' => $ctx['branch_id'],
        'connection_id' => $connId,
        'external_order_id' => 'TOKPED-ORD-BOX-1',
        'status' => 'UNMAPPED_SKU_HOLD',
        'gross_amount' => '450000.0000',
        'marketplace_fee_amount' => '0.0000',
        'net_settlement_amount' => '450000.0000',
        'payload' => json_encode(['items' => [['external_sku_id' => 'TOKPED-BOX-1', 'qty' => 2]]], JSON_THROW_ON_ERROR),
        'created_at' => now(),
        'updated_at' => now(),
    ]);

    // Cross-branch BM-B cannot resolve Branch A's hold order
    $this->withHeaders(array_merge($bmBHeaders, [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson("/api/channels/orders/{$holdOrderId}/resolve-mapping")
        ->assertForbidden()
        ->assertJsonPath('rule_code', 'BRANCH_CONTEXT_MISMATCH');

    // BM-A resolves hold order -> reserves 2 * 3 = 6 PCS; replay with same key does not double-reserve
    $resolveKey = RlsAndSodTestHarness::uuid7();
    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => $resolveKey,
    ]))->postJson("/api/channels/orders/{$holdOrderId}/resolve-mapping")
        ->assertOk()
        ->assertJsonPath('status', 'ORDER_SYNCED')
        ->assertJsonPath("reserved_products.{$ctx['product_id']}", 6);

    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => $resolveKey,
    ]))->postJson("/api/channels/orders/{$holdOrderId}/resolve-mapping")
        ->assertOk()
        ->assertHeader('X-Idempotency-Replay', 'true');

    $committed = (float) DB::connection('pgsql_super_admin')
        ->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('branch_id', $ctx['branch_id'])
        ->where('product_id', $ctx['product_id'])
        ->value('committed_qty');
    expect($committed)->toBe(6.0);

    // S-11: ChannelTokenCipher fails closed when APP_KEY is blank
    $originalKey = config('app.key');
    try {
        config(['app.key' => '']);
        expect(fn () => app(ChannelTokenCipher::class)->encrypt(['access_token' => 'secret']))
            ->toThrow(RuntimeException::class, 'APP_KEY');
    } finally {
        config(['app.key' => $originalKey]);
    }
});

it('enforces webhook throttle, replay window, deterministic dedup, payload merge, and job resilience (W2.2)', function (): void {
    $ctx = seedTenantForChannels('wh-resilience', 'wh@chan.id', 'BUSINESS', 'ACTIVE');

    $fakeShopee = new FakeChannelAdapter('SHOPEE');
    app(ChannelAdapterRegistry::class)->register($fakeShopee);
    $secret = (string) config('services.channels.shopee.webhook_secret');

    $connRes = $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/connections', [
        'branch_id' => $ctx['branch_id'],
        'provider' => 'SHOPEE',
        'external_shop_id' => 'SHOPEE-WH-777',
        'shop_name' => 'Webhook Resilience Shop',
        'access_token' => 'tok_wh_access',
        'buffer_qty' => 1,
    ])->assertCreated();
    $connectionId = (string) $connRes->json('connection.id');

    $this->withHeaders(array_merge($ctx['bm_headers'], [
        'Idempotency-Key' => RlsAndSodTestHarness::uuid7(),
    ]))->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connectionId,
        'external_sku_id' => 'SHP-WH-SKU',
        'product_id' => $ctx['product_id'],
    ])->assertCreated();

    $sendSigned = function (array $payload, array $extraServer = []) use ($secret) {
        $raw = json_encode($payload, JSON_THROW_ON_ERROR);
        $sig = hash_hmac('sha256', $raw, $secret);

        return $this->call(
            'POST',
            '/api/webhooks/channels/shopee',
            [],
            [],
            [],
            array_merge([
                'CONTENT_TYPE' => 'application/json',
                'HTTP_ACCEPT' => 'application/json',
                'HTTP_X_SHOPEE_SIGNATURE' => $sig,
            ], $extraServer),
            $raw,
        );
    };

    // 1. Replay window rejects stale (>300s), far-future (>300s), and malformed timestamps
    $staleTs = (string) (now()->getTimestamp() - 600);
    $sendSigned([
        'event_id' => 'evt-stale-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-WH-777',
    ], ['HTTP_X_SHOPEE_TIMESTAMP' => $staleTs])
        ->assertUnauthorized()
        ->assertJsonPath('error', 'WEBHOOK_TIMESTAMP_EXPIRED');

    $futureTs = (string) (now()->getTimestamp() + 600);
    $sendSigned([
        'event_id' => 'evt-future-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-WH-777',
    ], ['HTTP_X_WEBHOOK_TIMESTAMP' => $futureTs])
        ->assertUnauthorized()
        ->assertJsonPath('error', 'WEBHOOK_TIMESTAMP_EXPIRED');

    $sendSigned([
        'event_id' => 'evt-bad-ts-1',
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-WH-777',
    ], ['HTTP_X_SHOPEE_TIMESTAMP' => 'not-a-timestamp'])
        ->assertUnauthorized()
        ->assertJsonPath('error', 'INVALID_WEBHOOK_TIMESTAMP');

    // 2. Missing event_id uses deterministic sha256 fallback; replay returns 200 duplicate_ignored without double-reserving
    $noEventIdPayload = [
        'event_type' => 'ORDER_PAID',
        'shop_id' => 'SHOPEE-WH-777',
        'data' => [
            'external_order_id' => 'SHP-NO-EVT-ID-1',
            'gross_amount' => 150000,
            'marketplace_fee_amount' => 15000,
            'net_settlement_amount' => 135000,
            'items' => [
                ['external_sku_id' => 'SHP-WH-SKU', 'qty' => 2],
            ],
        ],
    ];
    $freshTs = (string) now()->getTimestamp();

    $first = $sendSigned($noEventIdPayload, ['HTTP_X_SHOPEE_TIMESTAMP' => $freshTs])
        ->assertOk()
        ->assertJsonPath('status', 'accepted');
    expect((string) $first->json('event_id'))->toStartWith('sha256:');

    $second = $sendSigned($noEventIdPayload, ['HTTP_X_SHOPEE_TIMESTAMP' => $freshTs])
        ->assertOk()
        ->assertJsonPath('status', 'duplicate_ignored')
        ->assertJsonPath('webhook_event_id', $first->json('webhook_event_id'))
        ->assertJsonPath('event_id', $first->json('event_id'));
    expect($second->json('webhook_event_id'))->toBe($first->json('webhook_event_id'));

    $committed = (float) DB::connection('pgsql_super_admin')
        ->table('branch_product_stocks')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('product_id', $ctx['product_id'])
        ->value('committed_qty');
    expect($committed)->toBe(2.0);

    // 3. PAYOUT_SETTLED merges payload JSON (preserving items & reserved_products) and is idempotent on replay
    $sendSigned([
        'event_id' => 'evt-settle-merge-1',
        'event_type' => 'PAYOUT_SETTLED',
        'shop_id' => 'SHOPEE-WH-777',
        'data' => [
            'external_order_id' => 'SHP-NO-EVT-ID-1',
            'settlement_id' => 'STL-MERGE-01',
            'gross_amount' => 150000,
            'marketplace_fee_amount' => 15000,
            'net_settlement_amount' => 135000,
        ],
    ], ['HTTP_X_SHOPEE_TIMESTAMP' => $freshTs])->assertOk();

    $order = DB::connection('pgsql_super_admin')
        ->table('sales_channel_orders')
        ->where('external_order_id', 'SHP-NO-EVT-ID-1')
        ->first();
    $decodedPayload = json_decode((string) $order->payload, true);
    expect($order->status)->toBe('PAYOUT_SETTLED')
        ->and($decodedPayload['items'])->toHaveCount(1)
        ->and($decodedPayload['reserved_products'][$ctx['product_id']])->toBe(2)
        ->and($decodedPayload['settlement_raw']['event_id'])->toBe('evt-settle-merge-1');

    // Duplicate settlement with different event_id does not post a second journal
    $sendSigned([
        'event_id' => 'evt-settle-merge-2',
        'event_type' => 'PAYOUT_SETTLED',
        'shop_id' => 'SHOPEE-WH-777',
        'data' => [
            'external_order_id' => 'SHP-NO-EVT-ID-1',
            'settlement_id' => 'STL-MERGE-01',
            'gross_amount' => 150000,
            'marketplace_fee_amount' => 15000,
            'net_settlement_amount' => 135000,
        ],
    ], ['HTTP_X_SHOPEE_TIMESTAMP' => $freshTs])->assertOk();

    $journalCount = DB::connection('pgsql_super_admin')
        ->table('journal_entries')
        ->where('tenant_id', $ctx['tenant_id'])
        ->where('source_type', 'CHANNEL_SETTLEMENT')
        ->count();
    expect($journalCount)->toBe(1);

    // 4. Queue job retry/backoff/timeout config and dead-letter failed() handler
    $dlqEventId = RlsAndSodTestHarness::uuid7();
    DB::connection('pgsql_super_admin')->table('channel_webhook_events')->insert([
        'id' => $dlqEventId,
        'provider' => 'SHOPEE',
        'event_id' => 'evt-dlq-test',
        'external_shop_id' => 'SHOPEE-WH-777',
        'payload' => '{}',
        'status' => 'RECEIVED',
        'created_at' => now(),
    ]);

    Log::spy();
    $webhookJob = new ProcessChannelWebhookJob($dlqEventId);
    expect($webhookJob->tries)->toBe(5)
        ->and($webhookJob->backoff)->toBe([10, 30, 60, 180, 600])
        ->and($webhookJob->timeout)->toBe(60);
    $webhookJob->failed(new RuntimeException('Simulated permanent webhook failure'));

    $dlqRow = DB::connection('pgsql_super_admin')
        ->table('channel_webhook_events')
        ->where('id', $dlqEventId)
        ->first();
    expect($dlqRow->status)->toBe('FAILED')
        ->and($dlqRow->failure_reason)->toContain('Simulated permanent webhook failure');

    $pushJob = new PushChannelStockJob($ctx['tenant_id'], $ctx['branch_id'], $ctx['product_id']);
    expect($pushJob->tries)->toBe(5)
        ->and($pushJob->backoff)->toBe([10, 30, 60, 180, 600])
        ->and($pushJob->timeout)->toBe(60);
    $pushJob->failed(new RuntimeException('Simulated stock push failure'));
    Log::shouldHaveReceived('error')->twice();

    // 5. S-04: Dedicated channel-webhooks throttle limiter returns 429 when burst limit is exceeded
    Cache::flush();
    $originalLimit = config('services.channels.webhook_rate_limit_per_minute');
    try {
        config(['services.channels.webhook_rate_limit_per_minute' => 2]);
        $sendSigned(['event_id' => 'evt-rl-1', 'event_type' => 'ORDER_PAID', 'shop_id' => 'UNKNOWN'])->assertOk();
        $sendSigned(['event_id' => 'evt-rl-2', 'event_type' => 'ORDER_PAID', 'shop_id' => 'UNKNOWN'])->assertOk();
        $sendSigned(['event_id' => 'evt-rl-3', 'event_type' => 'ORDER_PAID', 'shop_id' => 'UNKNOWN'])->assertTooManyRequests();
    } finally {
        config(['services.channels.webhook_rate_limit_per_minute' => $originalLimit]);
    }
});
