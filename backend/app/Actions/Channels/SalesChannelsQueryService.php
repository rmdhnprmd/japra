<?php

declare(strict_types=1);

namespace App\Actions\Channels;

use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Sales Channels entitlement gating, branch resolution, overview assembly,
 * and paginated marketplace order queries.
 */
final class SalesChannelsQueryService
{
    public function findConnectionBranchId(Tenant $tenant, string $connectionId): ?string
    {
        $branchId = DB::table('sales_channel_connections')
            ->where('tenant_id', $tenant->id)
            ->where('id', $connectionId)
            ->value('branch_id');

        return is_string($branchId) && $branchId !== '' ? $branchId : null;
    }

    public function findOrderBranchId(Tenant $tenant, string $orderId): ?string
    {
        $branchId = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenant->id)
            ->where('id', $orderId)
            ->value('branch_id');

        return is_string($branchId) && $branchId !== '' ? $branchId : null;
    }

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
            ->where(static fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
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
    public function overview(Tenant $tenant, ?string $branchId = null): array
    {
        $connections = DB::table('sales_channel_connections as c')
            ->leftJoin('branches as b', 'b.id', '=', 'c.branch_id')
            ->where('c.tenant_id', $tenant->id)
            ->when($branchId !== null, static fn ($q) => $q->where('c.branch_id', $branchId))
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
            ->when($branchId !== null, static fn ($q) => $q->where('c.branch_id', $branchId))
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

        $orders = $this->listOrders($tenant, null, $branchId);
        $statusCounts = DB::table('sales_channel_orders')
            ->where('tenant_id', $tenant->id)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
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
     * @return list<array<string, mixed>>
     */
    public function listOrders(Tenant $tenant, ?string $status, ?string $branchId = null, int $limit = 100, int $offset = 0): array
    {
        return DB::table('sales_channel_orders as o')
            ->join('sales_channel_connections as c', 'c.id', '=', 'o.connection_id')
            ->where('o.tenant_id', $tenant->id)
            ->when($branchId !== null, static fn ($q) => $q->where('o.branch_id', $branchId))
            ->when($status !== null && $status !== '', static fn ($q) => $q->where('o.status', strtoupper($status)))
            ->orderByDesc('o.created_at')
            ->offset(max(0, $offset))
            ->limit(max(1, min($limit, 100)))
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
     * @return array{orders: list<array<string, mixed>>, meta: array{current_page: int, per_page: int, total: int, last_page: int}}
     */
    public function paginateOrders(Tenant $tenant, ?string $status, ?string $branchId, int $page, int $perPage): array
    {
        $safePage = max(1, $page);
        $safePerPage = max(1, min($perPage, 100));

        $total = DB::table('sales_channel_orders as o')
            ->where('o.tenant_id', $tenant->id)
            ->when($branchId !== null, static fn ($q) => $q->where('o.branch_id', $branchId))
            ->when($status !== null && $status !== '', static fn ($q) => $q->where('o.status', strtoupper($status)))
            ->count();

        $orders = $this->listOrders($tenant, $status, $branchId, $safePerPage, ($safePage - 1) * $safePerPage);

        return [
            'orders' => $orders,
            'meta' => [
                'current_page' => $safePage,
                'per_page' => $safePerPage,
                'total' => $total,
                'last_page' => max(1, (int) ceil($total / $safePerPage)),
            ],
        ];
    }
}
