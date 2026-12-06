<?php

declare(strict_types=1);

namespace App\Services\Dashboard;

use Illuminate\Support\Facades\DB;

/**
 * Aggregates top selling products & categories for TA (30d) and top moving SKUs for Branch Manager (7d).
 */
final class TopProductsAggregator
{
    /**
     * @return array{
     *   window_days: int,
     *   total_revenue: float,
     *   products: list<array{
     *     product_id: string,
     *     sku: string,
     *     name: string,
     *     category_name: string,
     *     qty_sold: float,
     *     revenue: float,
     *     share_pct: float
     *   }>,
     *   categories: list<array{
     *     category_id: string,
     *     name: string,
     *     revenue: float,
     *     items_sold: float,
     *     share_pct: float
     *   }>
     * }
     */
    public function buildExecutiveTopProducts(string $tenantId, ?string $branchId, int $windowDays = 30): array
    {
        $since = now()->subDays($windowDays);

        $posRows = DB::table('pos_order_lines as pol')
            ->join('pos_orders as po', static function ($join): void {
                $join->on('po.id', '=', 'pol.pos_order_id')
                    ->on('po.tenant_id', '=', 'pol.tenant_id');
            })
            ->join('products as p', static function ($join): void {
                $join->on('p.id', '=', 'pol.product_id')
                    ->on('p.tenant_id', '=', 'pol.tenant_id');
            })
            ->leftJoin('product_categories as pc', static function ($join): void {
                $join->on('pc.id', '=', 'p.category_id')
                    ->on('pc.tenant_id', '=', 'p.tenant_id');
            })
            ->where('pol.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('po.branch_id', $branchId))
            ->whereIn('po.status', ['COMMITTED', 'PAID'])
            ->where('po.transaction_timestamp', '>=', $since)
            ->groupBy('p.id', 'p.sku', 'p.name', 'pc.id', 'pc.name')
            ->selectRaw("
                p.id as product_id,
                p.sku,
                p.name,
                COALESCE(pc.id::text, 'uncategorized') as category_id,
                COALESCE(pc.name, 'Uncategorized') as category_name,
                COALESCE(SUM(pol.qty), 0) as qty_sold,
                COALESCE(SUM(pol.line_total), 0) as revenue
            ")
            ->get();

        $b2bRows = DB::table('sales_invoice_lines as sil')
            ->join('sales_invoices as si', static function ($join): void {
                $join->on('si.id', '=', 'sil.sales_invoice_id')
                    ->on('si.tenant_id', '=', 'sil.tenant_id');
            })
            ->join('products as p', static function ($join): void {
                $join->on('p.id', '=', 'sil.product_id')
                    ->on('p.tenant_id', '=', 'sil.tenant_id');
            })
            ->leftJoin('product_categories as pc', static function ($join): void {
                $join->on('pc.id', '=', 'p.category_id')
                    ->on('pc.tenant_id', '=', 'p.tenant_id');
            })
            ->where('sil.tenant_id', $tenantId)
            ->when($branchId !== null && $branchId !== '', static fn ($q) => $q->where('si.branch_id', $branchId))
            ->whereNotIn('si.status', ['DRAFT', 'VOIDED'])
            ->where('si.created_at', '>=', $since)
            ->groupBy('p.id', 'p.sku', 'p.name', 'pc.id', 'pc.name')
            ->selectRaw("
                p.id as product_id,
                p.sku,
                p.name,
                COALESCE(pc.id::text, 'uncategorized') as category_id,
                COALESCE(pc.name, 'Uncategorized') as category_name,
                COALESCE(SUM(sil.qty), 0) as qty_sold,
                COALESCE(SUM(sil.line_total), 0) as revenue
            ")
            ->get();

        $productMap = [];
        $categoryMap = [];

        foreach ([$posRows, $b2bRows] as $collection) {
            foreach ($collection as $row) {
                $pid = (string) $row->product_id;
                $cid = (string) $row->category_id;
                $qty = (float) $row->qty_sold;
                $rev = (float) $row->revenue;

                if (! isset($productMap[$pid])) {
                    $productMap[$pid] = [
                        'product_id' => $pid,
                        'sku' => (string) $row->sku,
                        'name' => (string) $row->name,
                        'category_name' => (string) $row->category_name,
                        'qty_sold' => 0.0,
                        'revenue' => 0.0,
                    ];
                }
                $productMap[$pid]['qty_sold'] += $qty;
                $productMap[$pid]['revenue'] += $rev;

                if (! isset($categoryMap[$cid])) {
                    $categoryMap[$cid] = [
                        'category_id' => $cid,
                        'name' => (string) $row->category_name,
                        'revenue' => 0.0,
                        'items_sold' => 0.0,
                    ];
                }
                $categoryMap[$cid]['revenue'] += $rev;
                $categoryMap[$cid]['items_sold'] += $qty;
            }
        }

        $productsList = array_values($productMap);
        usort($productsList, static fn (array $a, array $b): int => $b['revenue'] <=> $a['revenue']);

        $categoriesList = array_values($categoryMap);
        usort($categoriesList, static fn (array $a, array $b): int => $b['revenue'] <=> $a['revenue']);

        $totalRevenue = array_sum(array_column($productsList, 'revenue'));

        $topProducts = array_map(
            static fn (array $item): array => [
                'product_id' => $item['product_id'],
                'sku' => $item['sku'],
                'name' => $item['name'],
                'category_name' => $item['category_name'],
                'qty_sold' => round($item['qty_sold'], 2),
                'revenue' => round($item['revenue'], 2),
                'share_pct' => $totalRevenue > 0 ? round(($item['revenue'] / $totalRevenue) * 100, 1) : 0.0,
            ],
            array_slice($productsList, 0, 5),
        );

        $topCategories = array_map(
            static fn (array $cat): array => [
                'category_id' => $cat['category_id'],
                'name' => $cat['name'],
                'revenue' => round($cat['revenue'], 2),
                'items_sold' => round($cat['items_sold'], 2),
                'share_pct' => $totalRevenue > 0 ? round(($cat['revenue'] / $totalRevenue) * 100, 1) : 0.0,
            ],
            array_slice($categoriesList, 0, 4),
        );

        return [
            'window_days' => $windowDays,
            'total_revenue' => round($totalRevenue, 2),
            'products' => $topProducts,
            'categories' => $topCategories,
        ];
    }

    /**
     * @return array{
     *   window_days: int,
     *   total_units: float,
     *   total_revenue: float,
     *   items: list<array{
     *     product_id: string,
     *     sku: string,
     *     name: string,
     *     qty_sold: float,
     *     revenue: float,
     *     on_hand_qty: float,
     *     share_pct: float
     *   }>
     * }
     */
    public function buildBranchTopMovingSkus(string $tenantId, string $branchId, int $windowDays = 7): array
    {
        $since = now()->subDays($windowDays);

        $rows = DB::table('pos_order_lines as pol')
            ->join('pos_orders as po', static function ($join): void {
                $join->on('po.id', '=', 'pol.pos_order_id')
                    ->on('po.tenant_id', '=', 'pol.tenant_id');
            })
            ->join('products as p', static function ($join): void {
                $join->on('p.id', '=', 'pol.product_id')
                    ->on('p.tenant_id', '=', 'pol.tenant_id');
            })
            ->leftJoin('branch_product_stocks as bps', static function ($join) use ($branchId): void {
                $join->on('bps.product_id', '=', 'p.id')
                    ->on('bps.tenant_id', '=', 'p.tenant_id')
                    ->where('bps.branch_id', '=', $branchId);
            })
            ->where('pol.tenant_id', $tenantId)
            ->where('po.branch_id', $branchId)
            ->whereIn('po.status', ['COMMITTED', 'PAID'])
            ->where('po.transaction_timestamp', '>=', $since)
            ->groupBy('p.id', 'p.sku', 'p.name', 'bps.on_hand_qty')
            ->selectRaw('
                p.id as product_id,
                p.sku,
                p.name,
                COALESCE(SUM(pol.qty), 0) as qty_sold,
                COALESCE(SUM(pol.line_total), 0) as revenue,
                COALESCE(bps.on_hand_qty, 0) as on_hand_qty
            ')
            ->orderByDesc('qty_sold')
            ->orderByDesc('revenue')
            ->limit(20)
            ->get();

        $totalUnits = 0.0;
        $totalRevenue = 0.0;
        foreach ($rows as $row) {
            $totalUnits += (float) $row->qty_sold;
            $totalRevenue += (float) $row->revenue;
        }

        $items = $rows->take(5)->map(static fn (object $row): array => [
            'product_id' => (string) $row->product_id,
            'sku' => (string) $row->sku,
            'name' => (string) $row->name,
            'qty_sold' => round((float) $row->qty_sold, 2),
            'revenue' => round((float) $row->revenue, 2),
            'on_hand_qty' => round((float) $row->on_hand_qty, 2),
            'share_pct' => $totalUnits > 0 ? round(((float) $row->qty_sold / $totalUnits) * 100, 1) : 0.0,
        ])->values()->all();

        return [
            'window_days' => $windowDays,
            'total_units' => round($totalUnits, 2),
            'total_revenue' => round($totalRevenue, 2),
            'items' => $items,
        ];
    }
}
