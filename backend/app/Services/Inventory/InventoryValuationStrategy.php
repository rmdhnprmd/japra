<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\BranchProductStock;
use App\Models\InventoryCostLayer;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Tenant;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * Unified Inventory Costing Valuation Strategy supporting AVCO (PSAK 202),
 * FIFO (chronological cost layers), and STANDARD (standard cost with PPV/variance).
 */
final class InventoryValuationStrategy
{
    public const METHOD_AVCO = 'AVCO';

    public const METHOD_FIFO = 'FIFO';

    public const METHOD_STANDARD = 'STANDARD';

    /** @var list<string> */
    public const SUPPORTED_METHODS = [
        self::METHOD_AVCO,
        self::METHOD_FIFO,
        self::METHOD_STANDARD,
    ];

    public function __construct(
        private readonly MovingAverageValuationService $movingAverage,
    ) {}

    /**
     * Resolves the active valuation method and standard cost for a (tenant, product) pair.
     *
     * @return array{method: string, standard_cost: float}
     */
    public function resolveConfig(string $tenantId, string $productId): array
    {
        $tenantMethod = (string) (Tenant::query()->whereKey($tenantId)->value('inventory_valuation_method') ?? self::METHOD_AVCO);
        $product = Product::withTrashed()
            ->where('tenant_id', $tenantId)
            ->whereKey($productId)
            ->first(['id', 'valuation_method', 'standard_cost']);

        $effective = strtoupper(trim((string) ($product?->valuation_method ?: $tenantMethod ?: self::METHOD_AVCO)));
        if (! in_array($effective, self::SUPPORTED_METHODS, true)) {
            $effective = self::METHOD_AVCO;
        }

        return [
            'method' => $effective,
            'standard_cost' => round((float) ($product?->standard_cost ?? 0.0), 4),
        ];
    }

    public function lockOrCreateStock(string $tenantId, string $branchId, string $productId): BranchProductStock
    {
        return $this->movingAverage->lockOrCreateStock($tenantId, $branchId, $productId);
    }

    /**
     * @return array{
     *   stock: BranchProductStock,
     *   movement: StockMovement,
     *   previous_qty: float,
     *   new_qty: float,
     *   previous_avg_cost: float,
     *   new_avg_cost: float,
     *   cogs_variance: float,
     *   purchase_price_variance: float,
     *   inventory_value_added: float,
     *   valuation_method: string,
     *   cost_layer_id: ?string
     * }
     */
    public function recordInbound(
        string $tenantId,
        string $branchId,
        string $productId,
        float $inQty,
        float $inUnitCost,
        string $movementType,
        string $referenceType,
        string $referenceId,
        ?CarbonInterface $occurredAt = null,
        ?string $batchId = null,
        ?string $binId = null,
        ?string $sourceLineId = null,
    ): array {
        if ($inQty <= 0.0) {
            throw new \InvalidArgumentException('Inbound stock quantity must be positive.');
        }

        $cfg = $this->resolveConfig($tenantId, $productId);
        $method = $cfg['method'];

        if ($method === self::METHOD_AVCO) {
            $res = $this->movingAverage->recordInbound(
                $tenantId,
                $branchId,
                $productId,
                $inQty,
                $inUnitCost,
                $movementType,
                $referenceType,
                $referenceId,
                $occurredAt,
                $batchId,
                $binId,
            );
            $res['purchase_price_variance'] = 0.0;
            $res['valuation_method'] = self::METHOD_AVCO;
            $res['cost_layer_id'] = null;

            return $res;
        }

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;
        $newQty = round($oldQty + $inQty, 4);
        $now = $occurredAt ?? Carbon::now();

        if ($method === self::METHOD_FIFO) {
            $cogsVariance = 0.0;
            $layerId = null;

            if ($oldQty >= 0.0) {
                $inventoryValueAdded = round($inQty * $inUnitCost, 4);
                $layerId = $this->createFifoLayer(
                    $tenantId,
                    $branchId,
                    $productId,
                    $batchId,
                    $binId,
                    $movementType,
                    $referenceId,
                    $sourceLineId,
                    $now,
                    $inQty,
                    $inUnitCost,
                );
            } elseif ($newQty < 0.0) {
                $cogsVariance = round($inQty * ($inUnitCost - $oldAvg), 4);
                $inventoryValueAdded = round($inQty * $oldAvg, 4);
            } else {
                $recoveredQty = abs($oldQty);
                $surplusQty = $newQty;
                $cogsVariance = round($recoveredQty * ($inUnitCost - $oldAvg), 4);
                $inventoryValueAdded = round(($recoveredQty * $oldAvg) + ($surplusQty * $inUnitCost), 4);
                if ($surplusQty > 0.0001) {
                    $layerId = $this->createFifoLayer(
                        $tenantId,
                        $branchId,
                        $productId,
                        $batchId,
                        $binId,
                        $movementType,
                        $referenceId,
                        $sourceLineId,
                        $now,
                        $surplusQty,
                        $inUnitCost,
                    );
                }
            }

            $newAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, $newQty > 0.0 ? $inUnitCost : $oldAvg);
            $stock->forceFill([
                'on_hand_qty' => number_format($newQty, 4, '.', ''),
                'avg_unit_cost' => number_format($newAvg, 4, '.', ''),
            ])->save();

            $movement = $this->movingAverage->createMovement(
                $stock,
                $movementType,
                $referenceType,
                $referenceId,
                $inQty,
                $inUnitCost,
                $newQty,
                $now,
                $batchId,
                $binId,
                self::METHOD_FIFO,
            );

            return [
                'stock' => $stock,
                'movement' => $movement,
                'previous_qty' => $oldQty,
                'new_qty' => $newQty,
                'previous_avg_cost' => $oldAvg,
                'new_avg_cost' => $newAvg,
                'cogs_variance' => $cogsVariance,
                'purchase_price_variance' => 0.0,
                'inventory_value_added' => $inventoryValueAdded,
                'valuation_method' => self::METHOD_FIFO,
                'cost_layer_id' => $layerId,
            ];
        }

        // STANDARD costing
        $stdCost = $cfg['standard_cost'];
        $inventoryValueAdded = round($inQty * $stdCost, 4);
        $actualTotal = round($inQty * $inUnitCost, 4);
        $ppv = round($actualTotal - $inventoryValueAdded, 4);

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($stdCost, 4, '.', ''),
        ])->save();

        $movement = $this->movingAverage->createMovement(
            $stock,
            $movementType,
            $referenceType,
            $referenceId,
            $inQty,
            $stdCost,
            $newQty,
            $now,
            $batchId,
            $binId,
            self::METHOD_STANDARD,
        );

        return [
            'stock' => $stock,
            'movement' => $movement,
            'previous_qty' => $oldQty,
            'new_qty' => $newQty,
            'previous_avg_cost' => $oldAvg,
            'new_avg_cost' => $stdCost,
            'cogs_variance' => 0.0,
            'purchase_price_variance' => $ppv,
            'inventory_value_added' => $inventoryValueAdded,
            'valuation_method' => self::METHOD_STANDARD,
            'cost_layer_id' => null,
        ];
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, unit_cost: float, total_cost: float, valuation_method: string}
     */
    public function recordOutbound(
        string $tenantId,
        string $branchId,
        string $productId,
        float $outQty,
        string $movementType,
        string $referenceType,
        string $referenceId,
        ?CarbonInterface $occurredAt = null,
        bool $allowNegative = false,
        ?string $batchId = null,
        ?string $binId = null,
    ): array {
        if ($outQty <= 0.0) {
            throw new \InvalidArgumentException('Outbound stock quantity must be positive.');
        }

        $cfg = $this->resolveConfig($tenantId, $productId);
        $method = $cfg['method'];

        if ($method === self::METHOD_AVCO) {
            $res = $this->movingAverage->recordOutbound(
                $tenantId,
                $branchId,
                $productId,
                $outQty,
                $movementType,
                $referenceType,
                $referenceId,
                $occurredAt,
                $allowNegative,
                $batchId,
                $binId,
            );
            $res['valuation_method'] = self::METHOD_AVCO;

            return $res;
        }

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;

        if (! $allowNegative && $oldQty + 0.0001 < $outQty) {
            throw new \DomainException(sprintf('Insufficient on-hand stock (available: %.4f, requested: %.4f).', $oldQty, $outQty));
        }

        $newQty = round($oldQty - $outQty, 4);
        $now = $occurredAt ?? Carbon::now();

        if ($method === self::METHOD_FIFO) {
            $fallbackCost = $oldAvg > 0.0 ? $oldAvg : $cfg['standard_cost'];
            $consumed = $this->consumeFifoLayers($tenantId, $branchId, $productId, $outQty, $fallbackCost);
            $totalCost = $consumed['total_cost'];
            $unitCost = round($totalCost / $outQty, 4);
            $nextAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, $unitCost);

            $stock->forceFill([
                'on_hand_qty' => number_format($newQty, 4, '.', ''),
                'avg_unit_cost' => number_format($nextAvg, 4, '.', ''),
            ])->save();

            $movement = $this->movingAverage->createMovement(
                $stock,
                $movementType,
                $referenceType,
                $referenceId,
                -$outQty,
                $unitCost,
                $newQty,
                $now,
                $batchId,
                $binId,
                self::METHOD_FIFO,
            );

            return [
                'stock' => $stock,
                'movement' => $movement,
                'unit_cost' => $unitCost,
                'total_cost' => $totalCost,
                'valuation_method' => self::METHOD_FIFO,
            ];
        }

        // STANDARD costing
        $stdCost = $cfg['standard_cost'];
        $totalCost = round($outQty * $stdCost, 4);
        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($stdCost, 4, '.', ''),
        ])->save();

        $movement = $this->movingAverage->createMovement(
            $stock,
            $movementType,
            $referenceType,
            $referenceId,
            -$outQty,
            $stdCost,
            $newQty,
            $now,
            $batchId,
            $binId,
            self::METHOD_STANDARD,
        );

        return [
            'stock' => $stock,
            'movement' => $movement,
            'unit_cost' => $stdCost,
            'total_cost' => $totalCost,
            'valuation_method' => self::METHOD_STANDARD,
        ];
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, previous_qty: float, new_qty: float, previous_avg_cost: float, new_avg_cost: float, inventory_value_removed: float, valuation_variance: float}
     */
    public function recordInboundReversal(
        string $tenantId,
        string $branchId,
        string $productId,
        float $outQty,
        float $originalUnitCost,
        string $movementType,
        string $referenceType,
        string $referenceId,
        ?CarbonInterface $occurredAt = null,
        ?string $batchId = null,
        ?string $binId = null,
        ?string $sourceLineId = null,
    ): array {
        if ($outQty <= 0.0) {
            throw new \InvalidArgumentException('Inbound reversal quantity must be positive.');
        }

        $cfg = $this->resolveConfig($tenantId, $productId);
        $method = $cfg['method'];

        if ($method === self::METHOD_AVCO) {
            return $this->movingAverage->recordInboundReversal(
                $tenantId,
                $branchId,
                $productId,
                $outQty,
                $originalUnitCost,
                $movementType,
                $referenceType,
                $referenceId,
                $occurredAt,
                $batchId,
                $binId,
            );
        }

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;
        if ($oldQty + 0.0001 < $outQty) {
            throw new \DomainException(sprintf('Insufficient on-hand stock (available: %.4f, requested: %.4f).', $oldQty, $outQty));
        }

        $newQty = max(0.0, round($oldQty - $outQty, 4));
        $now = $occurredAt ?? Carbon::now();

        if ($method === self::METHOD_FIFO) {
            $layerQuery = InventoryCostLayer::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('product_id', $productId)
                ->where('source_id', $referenceId)
                ->where('status', 'OPEN')
                ->lockForUpdate();

            if ($sourceLineId !== null) {
                $layerQuery->where('source_line_id', $sourceLineId);
            }

            $layer = $layerQuery->first();
            if ($layer instanceof InventoryCostLayer) {
                if ((float) $layer->qty_remaining + 0.0001 < $outQty) {
                    throw new \DomainException('Cannot reverse GRN: FIFO cost layer has already been partially or fully consumed.');
                }
                $layerUnitCost = (float) $layer->unit_cost;
                $remainingAfter = max(0.0, round((float) $layer->qty_remaining - $outQty, 4));
                $layer->forceFill([
                    'qty_remaining' => number_format($remainingAfter, 4, '.', ''),
                    'status' => $remainingAfter <= 0.00001 ? 'REVERSED' : 'OPEN',
                ])->save();
                $removedVal = round($outQty * $layerUnitCost, 4);
                $movementCost = $layerUnitCost;
            } else {
                $consumed = $this->consumeFifoLayers($tenantId, $branchId, $productId, $outQty, $originalUnitCost);
                $removedVal = $consumed['total_cost'];
                $movementCost = round($removedVal / $outQty, 4);
            }

            $newAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, $oldAvg);
            $stock->forceFill([
                'on_hand_qty' => number_format($newQty, 4, '.', ''),
                'avg_unit_cost' => number_format($newAvg, 4, '.', ''),
            ])->save();

            $movement = $this->movingAverage->createMovement(
                $stock,
                $movementType,
                $referenceType,
                $referenceId,
                -$outQty,
                $movementCost,
                $newQty,
                $now,
                $batchId,
                $binId,
                self::METHOD_FIFO,
            );

            return [
                'stock' => $stock,
                'movement' => $movement,
                'previous_qty' => $oldQty,
                'new_qty' => $newQty,
                'previous_avg_cost' => $oldAvg,
                'new_avg_cost' => $newAvg,
                'inventory_value_removed' => $removedVal,
                'valuation_variance' => round(($outQty * $originalUnitCost) - $removedVal, 4),
            ];
        }

        // STANDARD
        $stdCost = $cfg['standard_cost'];
        $removedVal = round($outQty * $stdCost, 4);
        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($stdCost, 4, '.', ''),
        ])->save();

        $movement = $this->movingAverage->createMovement(
            $stock,
            $movementType,
            $referenceType,
            $referenceId,
            -$outQty,
            $stdCost,
            $newQty,
            $now,
            $batchId,
            $binId,
            self::METHOD_STANDARD,
        );

        return [
            'stock' => $stock,
            'movement' => $movement,
            'previous_qty' => $oldQty,
            'new_qty' => $newQty,
            'previous_avg_cost' => $oldAvg,
            'new_avg_cost' => $stdCost,
            'inventory_value_removed' => $removedVal,
            'valuation_variance' => round(($outQty * $originalUnitCost) - $removedVal, 4),
        ];
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, unit_cost: float, value_delta: float}
     */
    public function recordOpnameAdjustment(
        string $tenantId,
        string $branchId,
        string $productId,
        float $varianceQty,
        string $referenceId,
        ?CarbonInterface $occurredAt = null,
        ?string $batchId = null,
        ?string $binId = null,
    ): array {
        $cfg = $this->resolveConfig($tenantId, $productId);
        if ($cfg['method'] === self::METHOD_AVCO) {
            return $this->movingAverage->recordOpnameAdjustment(
                $tenantId,
                $branchId,
                $productId,
                $varianceQty,
                $referenceId,
                $occurredAt,
                $batchId,
                $binId,
            );
        }

        return $this->recordSignedAdjustment(
            $tenantId,
            $branchId,
            $productId,
            $varianceQty,
            'OPNAME_ADJ',
            'STOCK_OPNAME',
            $referenceId,
            $occurredAt,
            $batchId,
            $binId,
            allowNegative: true,
        );
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, unit_cost: float, value_delta: float}
     */
    public function recordStockAdjustment(
        string $tenantId,
        string $branchId,
        string $productId,
        float $qtyDelta,
        string $referenceId,
        ?CarbonInterface $occurredAt = null,
        ?string $batchId = null,
        ?string $binId = null,
    ): array {
        if (abs($qtyDelta) < 0.0001) {
            throw new \InvalidArgumentException('Stock adjustment quantity delta cannot be zero.');
        }

        $cfg = $this->resolveConfig($tenantId, $productId);
        if ($cfg['method'] === self::METHOD_AVCO) {
            return $this->movingAverage->recordStockAdjustment(
                $tenantId,
                $branchId,
                $productId,
                $qtyDelta,
                $referenceId,
                $occurredAt,
                $batchId,
                $binId,
            );
        }

        return $this->recordSignedAdjustment(
            $tenantId,
            $branchId,
            $productId,
            $qtyDelta,
            'STOCK_ADJ',
            'STOCK_ADJUSTMENT',
            $referenceId,
            $occurredAt,
            $batchId,
            $binId,
            allowNegative: false,
        );
    }

    /**
     * Applies Landed Cost revaluation to inventory (AVCO avg_unit_cost, FIFO cost layer, or STANDARD variance),
     * splitting between remaining stock (Inventory) and already-sold stock (COGS).
     *
     * @return array{
     *   remaining_qty: float,
     *   sold_qty: float,
     *   inventory_capitalized: float,
     *   cogs_adjustment: float,
     *   variance_amount: float,
     *   unit_cost_increment: float
     * }
     */
    public function applyLandedCost(
        string $tenantId,
        string $branchId,
        string $productId,
        string $grnId,
        string $grnLineId,
        float $baseQty,
        float $allocatedCost,
        string $voucherId,
        ?CarbonInterface $occurredAt = null,
    ): array {
        if ($baseQty <= 0.0 || $allocatedCost <= 0.0) {
            return [
                'remaining_qty' => 0.0,
                'sold_qty' => 0.0,
                'inventory_capitalized' => 0.0,
                'cogs_adjustment' => 0.0,
                'variance_amount' => 0.0,
                'unit_cost_increment' => 0.0,
            ];
        }

        $cfg = $this->resolveConfig($tenantId, $productId);
        $method = $cfg['method'];
        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $unitIncrement = round($allocatedCost / $baseQty, 4);
        $now = $occurredAt ?? Carbon::now();

        if ($method === self::METHOD_STANDARD) {
            return [
                'remaining_qty' => min($baseQty, max(0.0, (float) $stock->on_hand_qty)),
                'sold_qty' => max(0.0, round($baseQty - min($baseQty, max(0.0, (float) $stock->on_hand_qty)), 4)),
                'inventory_capitalized' => 0.0,
                'cogs_adjustment' => 0.0,
                'variance_amount' => round($allocatedCost, 4),
                'unit_cost_increment' => $unitIncrement,
            ];
        }

        if ($method === self::METHOD_FIFO) {
            $layer = InventoryCostLayer::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('product_id', $productId)
                ->where('source_id', $grnId)
                ->when($grnLineId !== '', static fn ($q) => $q->where(static function ($sub) use ($grnLineId): void {
                    $sub->where('source_line_id', $grnLineId)->orWhereNull('source_line_id');
                }))
                ->orderByRaw('CASE WHEN source_line_id = ? THEN 0 ELSE 1 END', [$grnLineId])
                ->lockForUpdate()
                ->first();

            if ($layer instanceof InventoryCostLayer) {
                $remainingQty = min($baseQty, max(0.0, round((float) $layer->qty_remaining, 4)));
                $soldQty = max(0.0, round($baseQty - $remainingQty, 4));
                $inventoryCapitalized = $soldQty <= 0.0001
                    ? round($allocatedCost, 4)
                    : round($allocatedCost * ($remainingQty / $baseQty), 4);
                $cogsAdjustment = round($allocatedCost - $inventoryCapitalized, 4);

                $layer->forceFill([
                    'unit_cost' => number_format(round((float) $layer->unit_cost + $unitIncrement, 4), 4, '.', ''),
                    'landed_cost_added' => number_format(round((float) $layer->landed_cost_added + $inventoryCapitalized, 4), 4, '.', ''),
                ])->save();

                $nextAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, (float) $stock->avg_unit_cost);
                $stock->forceFill(['avg_unit_cost' => number_format($nextAvg, 4, '.', '')])->save();

                if ($inventoryCapitalized >= 0.0001) {
                    $this->movingAverage->createMovement(
                        $stock,
                        'LANDED_COST',
                        'LANDED_COST_VOUCHER',
                        $voucherId,
                        0.0,
                        $inventoryCapitalized,
                        (float) $stock->on_hand_qty,
                        $now,
                        $layer->batch_id,
                        $layer->bin_id,
                        self::METHOD_FIFO,
                    );
                }

                return [
                    'remaining_qty' => $remainingQty,
                    'sold_qty' => $soldQty,
                    'inventory_capitalized' => $inventoryCapitalized,
                    'cogs_adjustment' => $cogsAdjustment,
                    'variance_amount' => 0.0,
                    'unit_cost_increment' => $unitIncrement,
                ];
            }
        }

        // AVCO (or FIFO fallback if GRN predated FIFO switch)
        $onHand = max(0.0, round((float) $stock->on_hand_qty, 4));
        $remainingQty = min($baseQty, $onHand);
        $soldQty = max(0.0, round($baseQty - $remainingQty, 4));
        $inventoryCapitalized = $soldQty <= 0.0001
            ? round($allocatedCost, 4)
            : round($allocatedCost * ($remainingQty / $baseQty), 4);
        $cogsAdjustment = round($allocatedCost - $inventoryCapitalized, 4);

        if ($onHand > 0.0001 && $inventoryCapitalized > 0.0001) {
            $currentTotalVal = $onHand * (float) $stock->avg_unit_cost;
            $newAvg = round(($currentTotalVal + $inventoryCapitalized) / $onHand, 4);
            $stock->forceFill(['avg_unit_cost' => number_format($newAvg, 4, '.', '')])->save();

            $this->movingAverage->createMovement(
                $stock,
                'LANDED_COST',
                'LANDED_COST_VOUCHER',
                $voucherId,
                0.0,
                $inventoryCapitalized,
                (float) $stock->on_hand_qty,
                $now,
                null,
                null,
                $method,
            );
        }

        return [
            'remaining_qty' => $remainingQty,
            'sold_qty' => $soldQty,
            'inventory_capitalized' => $inventoryCapitalized,
            'cogs_adjustment' => $cogsAdjustment,
            'variance_amount' => 0.0,
            'unit_cost_increment' => $unitIncrement,
        ];
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, unit_cost: float, value_delta: float}
     */
    private function recordSignedAdjustment(
        string $tenantId,
        string $branchId,
        string $productId,
        float $qtyDelta,
        string $movementType,
        string $referenceType,
        string $referenceId,
        ?CarbonInterface $occurredAt,
        ?string $batchId,
        ?string $binId,
        bool $allowNegative,
    ): array {
        $cfg = $this->resolveConfig($tenantId, $productId);
        $method = $cfg['method'];
        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;
        $newQty = round($oldQty + $qtyDelta, 4);
        $now = $occurredAt ?? Carbon::now();

        if (! $allowNegative && $qtyDelta < 0.0 && $newQty < 0.0) {
            throw new \DomainException(sprintf('Insufficient on-hand stock for write-off (available: %.4f, adjustment: %.4f).', $oldQty, $qtyDelta));
        }

        if ($method === self::METHOD_STANDARD) {
            $stdCost = $cfg['standard_cost'];
            $stock->forceFill([
                'on_hand_qty' => number_format($newQty, 4, '.', ''),
                'avg_unit_cost' => number_format($stdCost, 4, '.', ''),
            ])->save();

            $movement = $this->movingAverage->createMovement(
                $stock,
                $movementType,
                $referenceType,
                $referenceId,
                $qtyDelta,
                $stdCost,
                $newQty,
                $now,
                $batchId,
                $binId,
                self::METHOD_STANDARD,
            );

            return [
                'stock' => $stock,
                'movement' => $movement,
                'unit_cost' => $stdCost,
                'value_delta' => round($qtyDelta * $stdCost, 4),
            ];
        }

        // FIFO signed adjustment
        if ($qtyDelta > 0.0) {
            $unitCost = $oldAvg > 0.0 ? $oldAvg : $cfg['standard_cost'];
            $this->createFifoLayer(
                $tenantId,
                $branchId,
                $productId,
                $batchId,
                $binId,
                $movementType,
                $referenceId,
                null,
                $now,
                $qtyDelta,
                $unitCost,
            );
            $nextAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, $unitCost);
            $valueDelta = round($qtyDelta * $unitCost, 4);
        } elseif ($qtyDelta < 0.0) {
            $absQty = abs($qtyDelta);
            $fallbackCost = $oldAvg > 0.0 ? $oldAvg : $cfg['standard_cost'];
            $consumed = $this->consumeFifoLayers($tenantId, $branchId, $productId, $absQty, $fallbackCost);
            $unitCost = round($consumed['total_cost'] / $absQty, 4);
            $nextAvg = $this->recomputeFifoAvgCost($tenantId, $branchId, $productId, $unitCost);
            $valueDelta = -$consumed['total_cost'];
        } else {
            $unitCost = $oldAvg;
            $nextAvg = $oldAvg;
            $valueDelta = 0.0;
        }

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($nextAvg, 4, '.', ''),
        ])->save();

        $movement = $this->movingAverage->createMovement(
            $stock,
            $movementType,
            $referenceType,
            $referenceId,
            $qtyDelta,
            $unitCost,
            $newQty,
            $now,
            $batchId,
            $binId,
            self::METHOD_FIFO,
        );

        return [
            'stock' => $stock,
            'movement' => $movement,
            'unit_cost' => $unitCost,
            'value_delta' => $valueDelta,
        ];
    }

    private function createFifoLayer(
        string $tenantId,
        string $branchId,
        string $productId,
        ?string $batchId,
        ?string $binId,
        string $sourceType,
        string $sourceId,
        ?string $sourceLineId,
        CarbonInterface $receivedAt,
        float $qty,
        float $unitCost,
    ): string {
        $layer = InventoryCostLayer::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $productId,
            'batch_id' => $batchId,
            'bin_id' => $binId,
            'source_type' => $sourceType,
            'source_id' => $sourceId,
            'source_line_id' => $sourceLineId,
            'received_at' => $receivedAt,
            'qty_original' => number_format($qty, 4, '.', ''),
            'qty_remaining' => number_format($qty, 4, '.', ''),
            'unit_cost' => number_format($unitCost, 4, '.', ''),
            'landed_cost_added' => '0.0000',
            'status' => 'OPEN',
            'is_sample_data' => false,
        ]);

        return $layer->id;
    }

    /**
     * @return array{total_cost: float}
     */
    private function consumeFifoLayers(
        string $tenantId,
        string $branchId,
        string $productId,
        float $outQty,
        float $fallbackUnitCost,
    ): array {
        $layers = InventoryCostLayer::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('product_id', $productId)
            ->where('status', 'OPEN')
            ->where('qty_remaining', '>', 0)
            ->orderBy('received_at')
            ->orderBy('created_at')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        $remaining = round($outQty, 4);
        $totalCost = 0.0;

        foreach ($layers as $layer) {
            if ($remaining <= 0.00001) {
                break;
            }
            $avail = round((float) $layer->qty_remaining, 4);
            if ($avail <= 0.0) {
                continue;
            }
            $take = min($avail, $remaining);
            $newRem = max(0.0, round($avail - $take, 4));
            $layer->forceFill([
                'qty_remaining' => number_format($newRem, 4, '.', ''),
                'status' => $newRem <= 0.00001 ? 'EXHAUSTED' : 'OPEN',
            ])->save();

            $totalCost += ($take * (float) $layer->unit_cost);
            $remaining = round($remaining - $take, 4);
        }

        if ($remaining > 0.0001) {
            $totalCost += ($remaining * $fallbackUnitCost);
        }

        return ['total_cost' => round($totalCost, 4)];
    }

    private function recomputeFifoAvgCost(string $tenantId, string $branchId, string $productId, float $fallbackCost): float
    {
        $row = InventoryCostLayer::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('product_id', $productId)
            ->where('status', 'OPEN')
            ->where('qty_remaining', '>', 0)
            ->selectRaw('COALESCE(SUM(qty_remaining), 0) as total_qty, COALESCE(SUM(qty_remaining * unit_cost), 0) as total_val')
            ->first();

        $totalQty = (float) ($row?->total_qty ?? 0.0);
        $totalVal = (float) ($row?->total_val ?? 0.0);

        return $totalQty > 0.0001 ? round($totalVal / $totalQty, 4) : round($fallbackCost, 4);
    }
}
