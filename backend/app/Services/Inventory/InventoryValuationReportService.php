<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\InventoryCostLayer;
use App\Models\StockMovement;
use App\Models\Tenant;
use App\Services\Accounting\SystemCoaCatalog;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generates As-of-Date Inventory Valuation (with GL COA 1130 reconciliation)
 * and Stock Aging / Dead Stock reports.
 */
final class InventoryValuationReportService
{
    private const AGING_BUCKETS = [
        '0_30' => '0–30 Days',
        '31_60' => '31–60 Days',
        '61_90' => '61–90 Days',
        'over_90' => '>90 Days (Dead Stock)',
    ];

    /**
     * @param  array{q?: ?string, category_id?: ?string, page?: int, per_page?: int}  $filters
     * @return array<string, mixed>
     */
    public function valuationAsOf(
        Tenant $tenant,
        ?Branch $branch,
        CarbonInterface $asOfDate,
        array $filters = [],
    ): array {
        $search = mb_strtolower(trim((string) ($filters['q'] ?? '')));
        $categoryId = isset($filters['category_id']) ? trim((string) $filters['category_id']) : '';
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 25)));

        $isTodayOrFuture = $asOfDate->toDateString() >= Carbon::today()->toDateString();

        $allRows = $isTodayOrFuture
            ? $this->buildLiveValuationRows($tenant, $branch)
            : $this->buildHistoricalValuationRows($tenant, $branch, $asOfDate);

        $subledgerTotal = 0.0;
        $totalQty = 0.0;
        $positiveSkus = 0;

        foreach ($allRows as $row) {
            $subledgerTotal += $row['total_value'];
            $totalQty += $row['qty_on_hand'];
            if ($row['qty_on_hand'] > 0.0001) {
                $positiveSkus += 1;
            }
        }

        $filtered = array_values(array_filter($allRows, static function (array $row) use ($search, $categoryId): bool {
            if ($categoryId !== '' && $row['category_id'] !== $categoryId) {
                return false;
            }
            if ($search !== '') {
                $haystack = mb_strtolower($row['sku'].' '.$row['product_name'].' '.($row['branch_name'] ?? ''));

                return str_contains($haystack, $search);
            }

            return true;
        }));

        usort($filtered, static fn (array $a, array $b): int => $b['total_value'] <=> $a['total_value']);

        $total = count($filtered);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $currentPage = min($page, $lastPage);
        $offset = ($currentPage - 1) * $perPage;
        $paged = array_slice($filtered, $offset, $perPage);

        $glBalance = $this->loadGlInventoryBalance($tenant->id, $branch?->id, $asOfDate);
        $subledgerRounded = round($subledgerTotal, 4);
        $variance = round($subledgerRounded - $glBalance, 4);

        return [
            'as_of_date' => $asOfDate->toDateString(),
            'is_historical' => ! $isTodayOrFuture,
            'default_valuation_method' => strtoupper((string) ($tenant->inventory_valuation_method ?? 'AVCO')),
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches',
            'data' => array_values($paged),
            'summary' => [
                'total_skus' => count($allRows),
                'positive_skus' => $positiveSkus,
                'total_qty' => round($totalQty, 4),
                'subledger_total' => $subledgerRounded,
                'gl_inventory_balance' => $glBalance,
                'variance' => $variance,
                'is_reconciled' => abs($variance) < 0.01,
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
     * @param  array{q?: ?string, bucket?: ?string, page?: int, per_page?: int}  $filters
     * @return array<string, mixed>
     */
    public function stockAging(
        Tenant $tenant,
        ?Branch $branch,
        CarbonInterface $asOfDate,
        array $filters = [],
    ): array {
        $search = mb_strtolower(trim((string) ($filters['q'] ?? '')));
        $bucketFilter = trim((string) ($filters['bucket'] ?? 'ALL'));
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 25)));

        $stocks = BranchProductStock::query()
            ->with([
                'branch:id,code,name',
                'product:id,sku,name,base_uom,category_id,is_stock_tracked,deleted_at',
                'product.category:id,name',
            ])
            ->where('tenant_id', $tenant->id)
            ->where('on_hand_qty', '>', 0)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->whereHas('product', static fn ($q) => $q->where('is_stock_tracked', true)->whereNull('deleted_at'))
            ->get();

        $asOfEnd = $asOfDate->copy()->endOfDay();

        $lastMovementRows = DB::table('stock_movements')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('occurred_at', '<=', $asOfEnd)
            ->groupBy('branch_id', 'product_id')
            ->selectRaw('branch_id, product_id, MAX(occurred_at) as last_movement_at, MAX(CASE WHEN qty > 0 THEN occurred_at END) as last_inbound_at, MAX(CASE WHEN qty < 0 THEN occurred_at END) as last_outbound_at')
            ->get();

        $movementMap = [];
        foreach ($lastMovementRows as $mr) {
            $movementMap[$mr->branch_id.':'.$mr->product_id] = $mr;
        }

        $buckets = [];
        foreach (self::AGING_BUCKETS as $key => $label) {
            $buckets[$key] = ['key' => $key, 'label' => $label, 'sku_count' => 0, 'total_qty' => 0.0, 'total_value' => 0.0];
        }

        $rows = [];
        foreach ($stocks as $stock) {
            $qty = round((float) $stock->on_hand_qty, 4);
            $avgCost = round((float) $stock->avg_unit_cost, 4);
            $value = round($qty * $avgCost, 4);

            $m = $movementMap[$stock->branch_id.':'.$stock->product_id] ?? null;
            $refDateRaw = $m?->last_outbound_at ?? $m?->last_inbound_at ?? $m?->last_movement_at ?? $stock->created_at;
            $refDate = $refDateRaw ? Carbon::parse((string) $refDateRaw) : $asOfDate;
            $ageDays = max(0, (int) $refDate->startOfDay()->diffInDays($asOfDate->copy()->startOfDay(), false));

            $bucketKey = match (true) {
                $ageDays <= 30 => '0_30',
                $ageDays <= 60 => '31_60',
                $ageDays <= 90 => '61_90',
                default => 'over_90',
            };

            $buckets[$bucketKey]['sku_count'] += 1;
            $buckets[$bucketKey]['total_qty'] = round($buckets[$bucketKey]['total_qty'] + $qty, 4);
            $buckets[$bucketKey]['total_value'] = round($buckets[$bucketKey]['total_value'] + $value, 4);

            if ($bucketFilter !== '' && $bucketFilter !== 'ALL' && $bucketFilter !== $bucketKey) {
                continue;
            }

            $sku = (string) ($stock->product?->sku ?? '');
            $name = (string) ($stock->product?->name ?? '');
            $branchName = (string) ($stock->branch?->name ?? '');

            if ($search !== '' && ! str_contains(mb_strtolower($sku.' '.$name.' '.$branchName), $search)) {
                continue;
            }

            $rows[] = [
                'branch_id' => $stock->branch_id,
                'branch_code' => $stock->branch?->code,
                'branch_name' => $stock->branch?->name,
                'product_id' => $stock->product_id,
                'sku' => $sku,
                'product_name' => $name,
                'category_name' => $stock->product?->category?->name,
                'base_uom' => $stock->product?->base_uom,
                'qty_on_hand' => $qty,
                'avg_unit_cost' => $avgCost,
                'total_value' => $value,
                'last_inbound_at' => $m?->last_inbound_at ? Carbon::parse((string) $m->last_inbound_at)->toIso8601String() : null,
                'last_outbound_at' => $m?->last_outbound_at ? Carbon::parse((string) $m->last_outbound_at)->toIso8601String() : null,
                'age_days' => $ageDays,
                'bucket' => $bucketKey,
                'bucket_label' => self::AGING_BUCKETS[$bucketKey],
            ];
        }

        usort($rows, static fn (array $a, array $b): int => $b['age_days'] <=> $a['age_days']);

        $total = count($rows);
        $lastPage = max(1, (int) ceil($total / $perPage));
        $currentPage = min($page, $lastPage);
        $offset = ($currentPage - 1) * $perPage;
        $paged = array_slice($rows, $offset, $perPage);

        return [
            'as_of_date' => $asOfDate->toDateString(),
            'branch_id' => $branch?->id,
            'branch_name' => $branch?->name ?? 'All Branches',
            'buckets' => array_values($buckets),
            'data' => array_values($paged),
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

    /** @return list<array<string, mixed>> */
    private function buildLiveValuationRows(Tenant $tenant, ?Branch $branch): array
    {
        $tenantMethod = strtoupper((string) ($tenant->inventory_valuation_method ?? 'AVCO'));

        $stocks = BranchProductStock::query()
            ->with([
                'branch:id,code,name',
                'product:id,sku,name,base_uom,category_id,is_stock_tracked,valuation_method,standard_cost,deleted_at',
                'product.category:id,name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->whereHas('product', static fn ($q) => $q->where('is_stock_tracked', true)->whereNull('deleted_at'))
            ->get();

        $fifoAgg = InventoryCostLayer::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('status', 'OPEN')
            ->where('qty_remaining', '>', 0)
            ->groupBy('branch_id', 'product_id')
            ->selectRaw('branch_id, product_id, COALESCE(SUM(qty_remaining), 0) as layer_qty, COALESCE(SUM(qty_remaining * unit_cost), 0) as layer_value, COUNT(*) as layers_count')
            ->get()
            ->keyBy(static fn ($r): string => $r->branch_id.':'.$r->product_id);

        $rows = [];
        foreach ($stocks as $stock) {
            $qty = round((float) $stock->on_hand_qty, 4);
            $method = strtoupper((string) ($stock->product?->valuation_method ?: $tenantMethod ?: 'AVCO'));
            $avgCost = round((float) $stock->avg_unit_cost, 4);
            $layersCount = 0;

            if ($method === 'STANDARD') {
                $avgCost = round((float) ($stock->product?->standard_cost ?? 0.0), 4);
                $totalValue = round($qty * $avgCost, 4);
            } elseif ($method === 'FIFO') {
                $layerRow = $fifoAgg->get($stock->branch_id.':'.$stock->product_id);
                if ($layerRow !== null && (float) $layerRow->layer_qty > 0.0001 && $qty > 0.0001) {
                    $layerQty = round((float) $layerRow->layer_qty, 4);
                    $layerVal = round((float) $layerRow->layer_value, 4);
                    $layersCount = (int) $layerRow->layers_count;
                    if (abs($layerQty - $qty) <= 0.0005) {
                        $totalValue = $layerVal;
                        $avgCost = round($layerVal / $qty, 4);
                    } else {
                        $avgCost = round($layerVal / $layerQty, 4);
                        $totalValue = round($qty * $avgCost, 4);
                    }
                } else {
                    $totalValue = round($qty * $avgCost, 4);
                }
            } else {
                $totalValue = round($qty * $avgCost, 4);
            }

            if (abs($qty) < 0.0001 && $avgCost <= 0.0) {
                continue;
            }
            $rows[] = [
                'branch_id' => $stock->branch_id,
                'branch_code' => $stock->branch?->code,
                'branch_name' => $stock->branch?->name,
                'product_id' => $stock->product_id,
                'sku' => (string) ($stock->product?->sku ?? ''),
                'product_name' => (string) ($stock->product?->name ?? ''),
                'category_id' => $stock->product?->category_id,
                'category_name' => $stock->product?->category?->name,
                'base_uom' => $stock->product?->base_uom,
                'valuation_method' => $method,
                'layers_count' => $layersCount,
                'qty_on_hand' => $qty,
                'avg_unit_cost' => $avgCost,
                'total_value' => $totalValue,
            ];
        }

        return $rows;
    }

    /** @return list<array<string, mixed>> */
    private function buildHistoricalValuationRows(Tenant $tenant, ?Branch $branch, CarbonInterface $asOfDate): array
    {
        $asOfEnd = $asOfDate->copy()->endOfDay();
        $tenantMethod = strtoupper((string) ($tenant->inventory_valuation_method ?? 'AVCO'));

        $movements = StockMovement::query()
            ->with([
                'branch:id,code,name',
                'product:id,sku,name,base_uom,category_id,is_stock_tracked,valuation_method,standard_cost,deleted_at',
                'product.category:id,name',
            ])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->where('occurred_at', '<=', $asOfEnd)
            ->orderBy('occurred_at')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        $state = [];
        $inboundTypes = ['GRN', 'OPENING_BALANCE', 'TRANSFER_IN', 'MFG_FG', 'SALES_RETURN', 'POS_VOID', 'POS_REFUND'];

        foreach ($movements as $m) {
            if (! $m->product || ! $m->product->is_stock_tracked || $m->product->deleted_at !== null) {
                continue;
            }
            $key = $m->branch_id.':'.$m->product_id;
            if (! isset($state[$key])) {
                $method = strtoupper((string) ($m->product->valuation_method ?: $tenantMethod ?: 'AVCO'));
                $state[$key] = [
                    'branch_id' => $m->branch_id,
                    'branch_code' => $m->branch?->code,
                    'branch_name' => $m->branch?->name,
                    'product_id' => $m->product_id,
                    'sku' => (string) $m->product->sku,
                    'product_name' => (string) $m->product->name,
                    'category_id' => $m->product->category_id,
                    'category_name' => $m->product->category?->name,
                    'base_uom' => $m->product->base_uom,
                    'valuation_method' => $method,
                    'standard_cost' => round((float) ($m->product->standard_cost ?? 0.0), 4),
                    'qty' => 0.0,
                    'avg' => 0.0,
                    'fifo_layers' => [],
                ];
            }

            $qty = (float) $m->qty;
            $unitCost = (float) $m->unit_cost;
            $oldQty = $state[$key]['qty'];
            $oldAvg = $state[$key]['avg'];
            $newQty = round($oldQty + $qty, 4);
            $method = $state[$key]['valuation_method'];

            if ($m->movement_type === 'LANDED_COST' && abs($qty) < 0.0001 && $unitCost > 0.0) {
                // Landed cost movement records total capitalized inventory value in unit_cost
                if ($method === 'FIFO' && $state[$key]['fifo_layers'] !== []) {
                    $totalLayerQty = array_sum(array_column($state[$key]['fifo_layers'], 'qty'));
                    if ($totalLayerQty > 0.0001) {
                        foreach ($state[$key]['fifo_layers'] as &$layer) {
                            $share = $unitCost * ($layer['qty'] / $totalLayerQty);
                            $layer['unit_cost'] = round($layer['unit_cost'] + ($share / $layer['qty']), 4);
                        }
                        unset($layer);
                    }
                } elseif ($oldQty > 0.0001) {
                    $state[$key]['avg'] = round((($oldQty * $oldAvg) + $unitCost) / $oldQty, 4);
                }
                continue;
            }

            if ($method === 'STANDARD') {
                $state[$key]['avg'] = $state[$key]['standard_cost'];
                $state[$key]['qty'] = $newQty;
                continue;
            }

            if ($method === 'FIFO') {
                if ($qty > 0.0) {
                    $layerCost = in_array($m->movement_type, $inboundTypes, true) ? $unitCost : ($oldAvg > 0.0 ? $oldAvg : $unitCost);
                    if ($oldQty < 0.0 && $newQty > 0.0) {
                        $state[$key]['fifo_layers'][] = ['qty' => $newQty, 'unit_cost' => $layerCost];
                    } elseif ($oldQty >= 0.0) {
                        $state[$key]['fifo_layers'][] = ['qty' => $qty, 'unit_cost' => $layerCost];
                    }
                } elseif ($qty < 0.0) {
                    $rem = abs($qty);
                    foreach ($state[$key]['fifo_layers'] as $idx => &$layer) {
                        if ($rem <= 0.00001) {
                            break;
                        }
                        $take = min($layer['qty'], $rem);
                        $layer['qty'] = round($layer['qty'] - $take, 4);
                        $rem = round($rem - $take, 4);
                        if ($layer['qty'] <= 0.00001) {
                            unset($state[$key]['fifo_layers'][$idx]);
                        }
                    }
                    unset($layer);
                    $state[$key]['fifo_layers'] = array_values($state[$key]['fifo_layers']);
                }
                $layerVal = 0.0;
                $layerQty = 0.0;
                foreach ($state[$key]['fifo_layers'] as $layer) {
                    $layerQty += $layer['qty'];
                    $layerVal += ($layer['qty'] * $layer['unit_cost']);
                }
                $state[$key]['qty'] = $newQty;
                $state[$key]['avg'] = $layerQty > 0.0001 ? round($layerVal / $layerQty, 4) : round($oldAvg, 4);
                continue;
            }

            if ($qty > 0.0 && in_array($m->movement_type, $inboundTypes, true)) {
                if ($oldQty >= 0.0) {
                    $state[$key]['avg'] = $newQty > 0.0 ? round((($oldQty * $oldAvg) + ($qty * $unitCost)) / $newQty, 4) : round($unitCost, 4);
                } elseif ($newQty >= 0.0) {
                    $state[$key]['avg'] = $newQty > 0.0 ? round($unitCost, 4) : round($oldAvg, 4);
                }
            }
            $state[$key]['qty'] = $newQty;
        }

        $rows = [];
        foreach ($state as $entry) {
            if (abs($entry['qty']) < 0.0001) {
                continue;
            }
            $totalValue = round($entry['qty'] * $entry['avg'], 4);
            if ($entry['valuation_method'] === 'FIFO' && $entry['fifo_layers'] !== []) {
                $layerVal = 0.0;
                foreach ($entry['fifo_layers'] as $layer) {
                    $layerVal += ($layer['qty'] * $layer['unit_cost']);
                }
                $totalValue = round($layerVal, 4);
            }
            $rows[] = [
                'branch_id' => $entry['branch_id'],
                'branch_code' => $entry['branch_code'],
                'branch_name' => $entry['branch_name'],
                'product_id' => $entry['product_id'],
                'sku' => $entry['sku'],
                'product_name' => $entry['product_name'],
                'category_id' => $entry['category_id'],
                'category_name' => $entry['category_name'],
                'base_uom' => $entry['base_uom'],
                'valuation_method' => $entry['valuation_method'],
                'layers_count' => count($entry['fifo_layers']),
                'qty_on_hand' => $entry['qty'],
                'avg_unit_cost' => $entry['avg'],
                'total_value' => $totalValue,
            ];
        }

        return $rows;
    }

    private function loadGlInventoryBalance(string $tenantId, ?string $branchId, CarbonInterface $asOfDate): float
    {
        $row = DB::table('journal_entry_lines as jel')
            ->join('journal_entries as je', 'je.id', '=', 'jel.journal_entry_id')
            ->join('chart_of_accounts as coa', 'coa.id', '=', 'jel.coa_id')
            ->where('je.tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('je.branch_id', $branchId))
            ->where('je.status', 'POSTED')
            ->where('je.posting_date', '<=', $asOfDate->toDateString())
            ->where('coa.code', SystemCoaCatalog::INVENTORY)
            ->selectRaw('COALESCE(SUM(jel.debit - jel.credit), 0) as balance')
            ->first();

        return round((float) ($row?->balance ?? 0.0), 4);
    }
}
