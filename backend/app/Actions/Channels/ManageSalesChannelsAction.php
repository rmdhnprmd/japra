<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Jobs\Channels\PushChannelStockJob;
use App\Models\Tenant;
use App\Services\Channels\ChannelTokenCipher;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Operational Sales Channels add-on use-cases (Tech 11 §1) with plan/entitlement gating.
 */
final class ManageSalesChannelsAction
{
    public function __construct(
        private readonly ChannelTokenCipher $cipher,
    ) {}

    /**
     * @return ?array{http_status: int, body: array<string, mixed>}
     */
    public function checkEntitlement(Tenant $tenant): ?array
    {
        if (strtoupper((string) $tenant->status) === 'TRIAL') {
            return null;
        }

        if (in_array(strtoupper((string) $tenant->subscription_tier), ['BUSINESS', 'ENTERPRISE', 'CUSTOM'], true)) {
            return null;
        }

        $entitled = DB::table('tenant_module_entitlements')
            ->where('tenant_id', $tenant->id)
            ->where('module_code', 'SALES_CHANNELS')
            ->where('is_enabled', true)
            ->where(static function ($q): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->exists();

        if ($entitled) {
            return null;
        }

        return [
            'http_status' => Response::HTTP_FORBIDDEN,
            'body' => [
                'error' => 'MODULE_NOT_IN_PLAN',
                'module' => 'SALES_CHANNELS',
                'message' => 'Sales Channels add-on requires Trial, Business, Enterprise, Custom plan, or active SALES_CHANNELS entitlement.',
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function overview(Tenant $tenant): array
    {
        $connections = DB::table('sales_channel_connections as c')
            ->leftJoin('branches as b', 'b.id', '=', 'c.branch_id')
            ->where('c.tenant_id', $tenant->id)
            ->orderByDesc('c.created_at')
            ->get([
                'c.id',
                'c.branch_id',
                'b.name as branch_name',
                'c.provider',
                'c.external_shop_id',
                'c.shop_name',
                'c.buffer_qty',
                'c.status',
                'c.token_expires_at',
                'c.created_at',
                'c.updated_at',
            ]);

        $mappings = DB::table('channel_sku_mappings as m')
            ->join('sales_channel_connections as c', 'c.id', '=', 'm.connection_id')
            ->join('products as p', 'p.id', '=', 'm.product_id')
            ->where('m.tenant_id', $tenant->id)
            ->orderByDesc('m.created_at')
            ->limit(100)
            ->get([
                'm.id',
                'm.connection_id',
                'c.provider',
                'c.external_shop_id',
                'm.external_sku_id',
                'm.external_variant_id',
                'm.product_id',
                'p.sku as product_sku',
                'p.name as product_name',
                'm.product_uom_id',
                'm.created_at',
            ]);

        $orders = $this->listOrders($tenant, null);

        $statusCounts = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenant->id)
            ->selectRaw('status, COUNT(*)::int AS total')
            ->groupBy('status')
            ->pluck('total', 'status');

        return [
            'summary' => [
                'connected_count' => $connections->where('status', 'CHANNEL_CONNECTED')->count(),
                'mapping_count' => $mappings->count(),
                'synced_orders' => (int) ($statusCounts['ORDER_SYNCED'] ?? 0),
                'unmapped_hold_orders' => (int) ($statusCounts['UNMAPPED_SKU_HOLD'] ?? 0),
                'oos_conflict_orders' => (int) ($statusCounts['OUT_OF_STOCK_CONFLICT'] ?? 0),
                'settled_orders' => (int) ($statusCounts['PAYOUT_SETTLED'] ?? 0),
            ],
            'connections' => $connections->values()->all(),
            'sku_mappings' => $mappings->values()->all(),
            'orders' => $orders,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createConnection(Tenant $tenant, array $data): array
    {
        $id = Uuid::v7()->toRfc4122();
        $encrypted = $this->cipher->encrypt([
            'access_token' => (string) $data['access_token'],
            'refresh_token' => (string) ($data['refresh_token'] ?? ''),
        ]);

        DB::table('sales_channel_connections')->insert([
            'id' => $id,
            'tenant_id' => $tenant->id,
            'branch_id' => (string) $data['branch_id'],
            'provider' => strtoupper((string) $data['provider']),
            'external_shop_id' => trim((string) $data['external_shop_id']),
            'shop_name' => isset($data['shop_name']) ? trim((string) $data['shop_name']) : null,
            'encrypted_tokens' => $encrypted,
            'token_expires_at' => $data['token_expires_at'] ?? now()->addDays(30),
            'buffer_qty' => max(0, (int) ($data['buffer_qty'] ?? 0)),
            'status' => 'CHANNEL_CONNECTED',
            'is_sample_data' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return (array) DB::table('sales_channel_connections')
            ->where('id', $id)
            ->first(['id', 'branch_id', 'provider', 'external_shop_id', 'shop_name', 'buffer_qty', 'status', 'token_expires_at', 'created_at']);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array<string, mixed>
     */
    public function updateConnection(Tenant $tenant, string $connectionId, array $data): ?array
    {
        $existing = DB::table('sales_channel_connections')
            ->where('tenant_id', $tenant->id)
            ->where('id', $connectionId)
            ->first();

        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('buffer_qty', $data)) {
            $updates['buffer_qty'] = max(0, (int) $data['buffer_qty']);
        }
        if (array_key_exists('status', $data)) {
            $updates['status'] = strtoupper((string) $data['status']);
        }
        if (array_key_exists('shop_name', $data)) {
            $updates['shop_name'] = $data['shop_name'] !== null ? trim((string) $data['shop_name']) : null;
        }
        if (isset($data['access_token']) && $data['access_token'] !== '') {
            $updates['encrypted_tokens'] = $this->cipher->encrypt([
                'access_token' => (string) $data['access_token'],
                'refresh_token' => (string) ($data['refresh_token'] ?? ''),
            ]);
            $updates['token_expires_at'] = $data['token_expires_at'] ?? now()->addDays(30);
        }

        DB::table('sales_channel_connections')
            ->where('id', $connectionId)
            ->update($updates);

        return (array) DB::table('sales_channel_connections')
            ->where('id', $connectionId)
            ->first(['id', 'branch_id', 'provider', 'external_shop_id', 'shop_name', 'buffer_qty', 'status', 'token_expires_at', 'updated_at']);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertSkuMapping(Tenant $tenant, array $data): array
    {
        $connection = DB::table('sales_channel_connections')
            ->where('tenant_id', $tenant->id)
            ->where('id', (string) $data['connection_id'])
            ->first(['id', 'branch_id']);

        if ($connection === null) {
            abort(Response::HTTP_NOT_FOUND, 'Sales channel connection not found.');
        }

        $variant = isset($data['external_variant_id']) && $data['external_variant_id'] !== ''
            ? trim((string) $data['external_variant_id'])
            : null;
        $sku = trim((string) $data['external_sku_id']);

        $existing = DB::table('channel_sku_mappings')
            ->where('tenant_id', $tenant->id)
            ->where('connection_id', $connection->id)
            ->where('external_sku_id', $sku)
            ->when(
                $variant !== null,
                static fn ($q) => $q->where('external_variant_id', $variant),
                static fn ($q) => $q->whereNull('external_variant_id'),
            )
            ->first(['id']);

        $mappingId = $existing !== null ? (string) $existing->id : Uuid::v7()->toRfc4122();
        if ($existing !== null) {
            DB::table('channel_sku_mappings')
                ->where('id', $mappingId)
                ->update([
                    'product_id' => (string) $data['product_id'],
                    'product_uom_id' => $data['product_uom_id'] ?? null,
                    'updated_at' => now(),
                ]);
        } else {
            DB::table('channel_sku_mappings')->insert([
                'id' => $mappingId,
                'tenant_id' => $tenant->id,
                'connection_id' => $connection->id,
                'external_sku_id' => $sku,
                'external_variant_id' => $variant,
                'product_id' => (string) $data['product_id'],
                'product_uom_id' => $data['product_uom_id'] ?? null,
                'is_sample_data' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        PushChannelStockJob::dispatch($tenant->id, (string) $connection->branch_id, (string) $data['product_id']);

        return (array) DB::table('channel_sku_mappings')
            ->where('id', $mappingId)
            ->first();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listOrders(Tenant $tenant, ?string $status): array
    {
        return DB::table('sales_channel_orders as o')
            ->join('sales_channel_connections as c', 'c.id', '=', 'o.connection_id')
            ->where('o.tenant_id', $tenant->id)
            ->when($status !== null && $status !== '', static fn ($q) => $q->where('o.status', strtoupper($status)))
            ->orderByDesc('o.created_at')
            ->limit(100)
            ->get([
                'o.id',
                'o.branch_id',
                'o.connection_id',
                'c.provider',
                'c.external_shop_id',
                'o.external_order_id',
                'o.status',
                'o.gross_amount',
                'o.marketplace_fee_amount',
                'o.net_settlement_amount',
                'o.settlement_id',
                'o.tracking_number',
                'o.journal_entry_id',
                'o.settled_at',
                'o.created_at',
            ])
            ->map(static fn ($row): array => (array) $row)
            ->values()
            ->all();
    }

    /**
     * Re-evaluates an UNMAPPED_SKU_HOLD order after SKU mappings have been configured.
     *
     * @return array{http_status: int, body: array<string, mixed>}
     */
    public function resolveUnmappedOrder(Tenant $tenant, string $orderId): array
    {
        $order = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $orderId)
            ->lockForUpdate()
            ->first();

        if ($order === null) {
            return ['http_status' => Response::HTTP_NOT_FOUND, 'body' => ['error' => 'ORDER_NOT_FOUND']];
        }

        if ($order->status !== 'UNMAPPED_SKU_HOLD') {
            return [
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => ['error' => 'ORDER_NOT_IN_UNMAPPED_HOLD', 'status' => $order->status],
            ];
        }

        /** @var array<string, mixed> $payload */
        $payload = json_decode((string) $order->payload, true) ?: [];
        /** @var list<array{external_sku_id: string, external_variant_id?: ?string, qty: float}> $items */
        $items = is_array($payload['items'] ?? null) ? $payload['items'] : [];

        $requiredByProduct = [];
        foreach ($items as $item) {
            $variant = $item['external_variant_id'] ?? null;
            $mapping = DB::table('channel_sku_mappings')
                ->where('tenant_id', $tenant->id)
                ->where('connection_id', $order->connection_id)
                ->where('external_sku_id', $item['external_sku_id'])
                ->when(
                    $variant !== null && $variant !== '',
                    static fn ($q) => $q->where('external_variant_id', $variant),
                    static fn ($q) => $q->whereNull('external_variant_id'),
                )
                ->first(['product_id']);

            if ($mapping === null) {
                return [
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => ['error' => 'SKU_STILL_UNMAPPED', 'external_sku_id' => $item['external_sku_id']],
                ];
            }

            $pid = (string) $mapping->product_id;
            $requiredByProduct[$pid] = ($requiredByProduct[$pid] ?? 0.0) + (float) ($item['qty'] ?? 1);
        }

        $newStatus = 'ORDER_SYNCED';
        $reservedProducts = [];
        $lockedStocks = [];

        foreach ($requiredByProduct as $pid => $neededQty) {
            $stock = DB::table('branch_product_stocks')
                ->where('tenant_id', $tenant->id)
                ->where('branch_id', $order->branch_id)
                ->where('product_id', $pid)
                ->lockForUpdate()
                ->first();

            $available = $stock !== null ? ((float) $stock->on_hand_qty - (float) $stock->committed_qty) : 0.0;
            if ($stock === null || $available + 0.0001 < $neededQty) {
                $newStatus = 'OUT_OF_STOCK_CONFLICT';
                break;
            }
            $lockedStocks[$pid] = ['stock' => $stock, 'qty' => $neededQty];
        }

        if ($newStatus === 'ORDER_SYNCED') {
            foreach ($lockedStocks as $pid => $entry) {
                $newCommitted = round((float) $entry['stock']->committed_qty + $entry['qty'], 4);
                DB::table('branch_product_stocks')
                    ->where('id', $entry['stock']->id)
                    ->update(['committed_qty' => number_format($newCommitted, 4, '.', ''), 'updated_at' => now()]);
                $reservedProducts[$pid] = $entry['qty'];
                PushChannelStockJob::dispatch($tenant->id, (string) $order->branch_id, $pid);
            }
        }

        $payload['reserved_products'] = $reservedProducts;
        $payload['unmapped_skus'] = [];

        DB::table('sales_channel_orders')
            ->where('id', $order->id)
            ->update([
                'status' => $newStatus,
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
                'updated_at' => now(),
            ]);

        return [
            'http_status' => Response::HTTP_OK,
            'body' => ['id' => $order->id, 'status' => $newStatus, 'reserved_products' => $reservedProducts],
        ];
    }
}
