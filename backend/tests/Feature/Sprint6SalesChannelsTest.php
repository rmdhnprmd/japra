<?php

declare(strict_types=1);

use App\Jobs\Channels\PushChannelStockJob;
use App\Services\Channels\ChannelAdapterRegistry;
use App\Services\Channels\FakeChannelAdapter;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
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

    $user = \App\Models\User::on('pgsql_super_admin')->findOrFail($userId);
    $token = $user->createToken('channels-test')->plainTextToken;

    return [
        'tenant_id' => $tenantId,
        'bu_id' => $buId,
        'branch_id' => $branchId,
        'user_id' => $userId,
        'product_id' => $productId,
        'headers' => ['Authorization' => "Bearer {$token}"],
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

    // 1. Create Shopee connection with buffer_qty = 2
    $connRes = $this->withHeaders(array_merge($ctx['headers'], [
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
    $this->withHeaders($ctx['headers'])->postJson('/api/channels/sku-mappings', [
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
    $this->withHeaders($ctx['headers'])->postJson('/api/channels/sku-mappings', [
        'connection_id' => $connectionId,
        'external_sku_id' => 'SHP-UNKNOWN-SKU',
        'product_id' => $ctx['product_id'],
    ])->assertCreated();

    $this->withHeaders($ctx['headers'])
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
});
