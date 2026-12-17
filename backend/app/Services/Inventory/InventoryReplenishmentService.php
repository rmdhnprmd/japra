<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\PurchaseOrderLine;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;

/**
 * Evaluates branch stock against min_reorder_level, accounting for committed stock,
 * incoming approved POs, incoming in-transit branch transfers, last suppliers, and surplus branches.
 */
final class InventoryReplenishmentService
{
    /**
     * @param  array{status?: ?string, q?: ?string, page?: int, per_page?: int}  $filters
     * @return array{data: list<array<string, mixed>>, summary: array<string, mixed>, meta: array<string, int>}
     */
    public function list(Tenant $tenant, ?Branch $branch, array $filters = []): array
    {
        $statusFilter = strtoupper(trim((string) ($filters['status'] ?? 'ALL')));
        $search = mb_strtolower(trim((string) ($filters['q'] ?? '')));
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 25)));

        $stocks = BranchProductStock::query()
            ->with([
                'branch:id,code,name,business_unit_id',
                'product:id,sku,name,base_uom,is_stock_tracked,deleted_at',
            ])
            ->where('tenant_id', $tenant->id)
            ->where('min_reorder_level', '>', 0)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->whereHas('product', static fn ($q) => $q->where('is_stock_tracked', true)->whereNull('deleted_at'))
            ->get();

        if ($stocks->isEmpty()) {
            return [
                'data' => [],
                'summary' => [
                    'total_tracked_items' => 0,
                    'critical_count' => 0,
                    'low_count' => 0,
                    'covered_count' => 0,
                    'healthy_count' => 0,
                    'total_shortfall_qty' => 0.0,
                ],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => $perPage,
                    'total' => 0,
                    'from' => null,
                    'to' => null,
                    'has_more' => false,
                ],
            ];
        }

        $productIds = $stocks->pluck('product_id')->unique()->values()->all();
        $branchIds = $stocks->pluck('branch_id')->unique()->values()->all();

        $incomingPoMap = $this->loadIncomingPoMap($tenant->id, $branchIds, $productIds);
        $incomingTransferMap = $this->loadIncomingTransferMap($tenant->id, $branchIds, $productIds);
        $lastSupplierMap = $this->loadLastSupplierMap($tenant->id, $productIds);
        $surplusMap = $this->loadSurplusBranchesMap($tenant->id, $productIds);

        $rows = [];
        $criticalCount = 0;
        $lowCount = 0;
        $coveredCount = 0;
        $healthyCount = 0;
        $totalShortfall = 0.0;

        foreach ($stocks as $stock) {
            $onHand = round((float) $stock->on_hand_qty, 4);
            $committed = round((float) $stock->committed_qty, 4);
            $available = round($onHand - $committed, 4);
            $minReorder = round((float) $stock->min_reorder_level, 4);
            $key = $stock->branch_id.':'.$stock->product_id;

            $incomingPo = $incomingPoMap[$key] ?? 0.0;
            $incomingTransfer = $incomingTransferMap[$key] ?? 0.0;
            $projected = round($available + $incomingPo + $incomingTransfer, 4);
            $shortfall = round(max(0.0, $minReorder - $projected), 4);

            if ($available <= 0.0 && $projected <= $minReorder) {
                $status = 'CRITICAL';
                $criticalCount += 1;
            } elseif ($projected <= $minReorder) {
                $status = 'LOW';
                $lowCount += 1;
            } elseif ($available <= $minReorder) {
                $status = 'COVERED_BY_INCOMING';
                $coveredCount += 1;
            } else {
                $status = 'HEALTHY';
                $healthyCount += 1;
            }

            if ($shortfall > 0.0) {
                $totalShortfall += $shortfall;
            }

            if ($statusFilter === 'ACTIONABLE' && ! in_array($status, ['CRITICAL', 'LOW'], true)) {
                continue;
            }
            if ($statusFilter !== '' && $statusFilter !== 'ALL' && $statusFilter !== 'ACTIONABLE' && $status !== $statusFilter) {
                continue;
            }

            $sku = (string) ($stock->product?->sku ?? '');
            $name = (string) ($stock->product?->name ?? '');
            $branchName = (string) ($stock->branch?->name ?? '');

            if ($search !== '') {
                $haystack = mb_strtolower($sku.' '.$name.' '.$branchName);
                if (! str_contains($haystack, $search)) {
                    continue;
                }
            }

            $surplusBranches = array_values(array_filter(
                $surplusMap[$stock->product_id] ?? [],
                static fn (array $sb): bool => $sb['branch_id'] !== $stock->branch_id,
            ));

            $lastSupplier = $lastSupplierMap[$stock->product_id] ?? null;
            $avgCost = round((float) $stock->avg_unit_cost, 4);

            $rows[] = [
                'branch_id' => $stock->branch_id,
                'branch_code' => $stock->branch?->code,
                'branch_name' => $stock->branch?->name,
                'product_id' => $stock->product_id,
                'sku' => $sku,
                'product_name' => $name,
                'base_uom' => $stock->product?->base_uom,
                'on_hand_qty' => $onHand,
                'committed_qty' => $committed,
                'available_qty' => $available,
                'min_reorder_level' => $minReorder,
                'incoming_po_qty' => $incomingPo,
                'incoming_transfer_qty' => $incomingTransfer,
                'projected_qty' => $projected,
                'shortfall_qty' => $shortfall,
                'suggested_order_qty' => $shortfall > 0 ? max(1.0, ceil($shortfall)) : 0.0,
                'avg_unit_cost' => $avgCost,
                'estimated_unit_price' => $lastSupplier['unit_price'] ?? $avgCost,
                'preferred_supplier_id' => $lastSupplier['supplier_id'] ?? null,
                'preferred_supplier_name' => $lastSupplier['supplier_name'] ?? null,
                'surplus_branches' => $surplusBranches,
                'status' => $status,
            ];
        }

        $priorityOrder = ['CRITICAL' => 0, 'LOW' => 1, 'COVERED_BY_INCOMING' => 2, 'HEALTHY' => 3];
        usort($rows, static function (array $a, array $b) use ($priorityOrder): int {
            $pa = $priorityOrder[$a['status']] ?? 9;
            $pb = $priorityOrder[$b['status']] ?? 9;
            if ($pa !== $pb) {
                return $pa <=> $pb;
            }

            return $b['shortfall_qty'] <=> $a['shortfall_qty'];
        });

        $total = count($rows);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $currentPage = min($page, $lastPage);
        $offset = ($currentPage - 1) * $perPage;
        $paged = array_slice($rows, $offset, $perPage);

        return [
            'data' => array_values($paged),
            'summary' => [
                'total_tracked_items' => $stocks->count(),
                'critical_count' => $criticalCount,
                'low_count' => $lowCount,
                'covered_count' => $coveredCount,
                'healthy_count' => $healthyCount,
                'total_shortfall_qty' => round($totalShortfall, 4),
            ],
            'meta' => [
                'current_page' => $currentPage,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'total' => $total,
                'from' => $total > 0 ? $offset + 1 : null,
                'to' => $total > 0 ? $offset + count($paged) : null,
                'has_more' => $currentPage < $lastPage,
            ],
        ];
    }

    /**
     * @param  list<string>  $branchIds
     * @param  list<string>  $productIds
     * @return array<string, float>
     */
    private function loadIncomingPoMap(string $tenantId, array $branchIds, array $productIds): array
    {
        $rows = DB::table('purchase_order_lines as pol')
            ->join('purchase_orders as po', 'po.id', '=', 'pol.purchase_order_id')
            ->where('po.tenant_id', $tenantId)
            ->whereIn('po.branch_id', $branchIds)
            ->whereIn('pol.product_id', $productIds)
            ->whereIn('po.status', ['APPROVED', 'PARTIALLY_RECEIVED'])
            ->whereRaw('pol.ordered_qty > pol.received_qty')
            ->groupBy('po.branch_id', 'pol.product_id')
            ->selectRaw('po.branch_id, pol.product_id, SUM((pol.ordered_qty - pol.received_qty) * pol.conversion_to_base) as incoming_qty')
            ->get();

        $map = [];
        foreach ($rows as $row) {
            $map[$row->branch_id.':'.$row->product_id] = round((float) $row->incoming_qty, 4);
        }

        return $map;
    }

    /**
     * @param  list<string>  $branchIds
     * @param  list<string>  $productIds
     * @return array<string, float>
     */
    private function loadIncomingTransferMap(string $tenantId, array $branchIds, array $productIds): array
    {
        $rows = DB::table('branch_transfer_lines as btl')
            ->join('branch_transfers as bt', 'bt.id', '=', 'btl.branch_transfer_id')
            ->where('bt.tenant_id', $tenantId)
            ->whereIn('bt.destination_branch_id', $branchIds)
            ->whereIn('btl.product_id', $productIds)
            ->where('bt.status', 'IN_TRANSIT')
            ->whereRaw('btl.dispatched_qty > btl.received_qty')
            ->groupBy('bt.destination_branch_id', 'btl.product_id')
            ->selectRaw('bt.destination_branch_id as branch_id, btl.product_id, SUM(btl.dispatched_qty - btl.received_qty) as incoming_qty')
            ->get();

        $map = [];
        foreach ($rows as $row) {
            $map[$row->branch_id.':'.$row->product_id] = round((float) $row->incoming_qty, 4);
        }

        return $map;
    }

    /**
     * @param  list<string>  $productIds
     * @return array<string, array{supplier_id: string, supplier_name: string, unit_price: float}>
     */
    private function loadLastSupplierMap(string $tenantId, array $productIds): array
    {
        $rows = PurchaseOrderLine::query()
            ->join('purchase_orders as po', 'po.id', '=', 'purchase_order_lines.purchase_order_id')
            ->join('suppliers as s', 's.id', '=', 'po.supplier_id')
            ->where('po.tenant_id', $tenantId)
            ->whereIn('purchase_order_lines.product_id', $productIds)
            ->where('po.status', '!=', 'CANCELLED')
            ->whereNull('s.deleted_at')
            ->orderByDesc('po.created_at')
            ->get([
                'purchase_order_lines.product_id',
                'purchase_order_lines.unit_price',
                'purchase_order_lines.conversion_to_base',
                's.id as supplier_id',
                's.name as supplier_name',
            ]);

        $map = [];
        foreach ($rows as $row) {
            if (isset($map[$row->product_id])) {
                continue;
            }
            $conv = max(1.0, (float) $row->conversion_to_base);
            $map[$row->product_id] = [
                'supplier_id' => (string) $row->supplier_id,
                'supplier_name' => (string) $row->supplier_name,
                'unit_price' => round(((float) $row->unit_price) / $conv, 4),
            ];
        }

        return $map;
    }

    /**
     * @param  list<string>  $productIds
     * @return array<string, list<array{branch_id: string, branch_code: ?string, branch_name: ?string, surplus_qty: float}>>
     */
    private function loadSurplusBranchesMap(string $tenantId, array $productIds): array
    {
        $stocks = BranchProductStock::query()
            ->with('branch:id,code,name,status')
            ->where('tenant_id', $tenantId)
            ->whereIn('product_id', $productIds)
            ->whereRaw('(on_hand_qty - committed_qty) > min_reorder_level')
            ->get();

        $map = [];
        foreach ($stocks as $stock) {
            if (! $stock->branch || $stock->branch->status !== 'ACTIVE') {
                continue;
            }
            $available = round((float) $stock->on_hand_qty - (float) $stock->committed_qty, 4);
            $surplus = round($available - (float) $stock->min_reorder_level, 4);
            if ($surplus <= 0.0) {
                continue;
            }

            $map[$stock->product_id][] = [
                'branch_id' => $stock->branch_id,
                'branch_code' => $stock->branch->code,
                'branch_name' => $stock->branch->name,
                'surplus_qty' => $surplus,
            ];
        }

        return $map;
    }
}
