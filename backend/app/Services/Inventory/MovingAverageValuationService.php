<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\BranchProductStock;
use App\Models\StockMovement;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Symfony\Component\Uid\Uuid;

/**
 * PSAK 202 Per-Branch Moving Average Inventory Valuation Engine (PRD 05 §6.6).
 *
 * Includes deterministic negative-stock recovery formulas:
 * - Case A (old_qty >= 0): weighted moving average; cogs_variance = 0
 * - Case B (old_qty < 0 and old_qty + in_qty < 0): avg stays old_avg; cogs_variance = in_qty * (in_cost - old_avg)
 * - Case C (old_qty < 0 and old_qty + in_qty >= 0): recovered = abs(old_qty);
 *   cogs_variance = recovered * (in_cost - old_avg); new_avg = in_cost (if new_qty > 0 else old_avg)
 */
final class MovingAverageValuationService
{
    /**
     * @return array{
     *   stock: BranchProductStock,
     *   movement: StockMovement,
     *   previous_qty: float,
     *   new_qty: float,
     *   previous_avg_cost: float,
     *   new_avg_cost: float,
     *   cogs_variance: float,
     *   inventory_value_added: float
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
    ): array {
        if ($inQty <= 0.0) {
            throw new \InvalidArgumentException('Inbound stock quantity must be positive.');
        }

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;
        $newQty = round($oldQty + $inQty, 4);
        $cogsVariance = 0.0;

        if ($oldQty >= 0.0) {
            $totalOldVal = $oldQty * $oldAvg;
            $totalInVal = $inQty * $inUnitCost;
            $newAvg = $newQty > 0.0 ? round(($totalOldVal + $totalInVal) / $newQty, 4) : round($inUnitCost, 4);
            $inventoryValueAdded = round($totalInVal, 4);
        } elseif ($newQty < 0.0) {
            // Still negative after inbound: all inbound units settle previously oversold negative balance
            $cogsVariance = round($inQty * ($inUnitCost - $oldAvg), 4);
            $newAvg = round($oldAvg, 4);
            $inventoryValueAdded = round($inQty * $oldAvg, 4);
        } else {
            // Negative balance fully recovered and crosses into >= 0
            $recoveredQty = abs($oldQty);
            $surplusQty = $newQty;
            $cogsVariance = round($recoveredQty * ($inUnitCost - $oldAvg), 4);
            $newAvg = $surplusQty > 0.0 ? round($inUnitCost, 4) : round($oldAvg, 4);
            $inventoryValueAdded = round(($recoveredQty * $oldAvg) + ($surplusQty * $inUnitCost), 4);
        }

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($newAvg, 4, '.', ''),
        ])->save();

        $movement = $this->createMovement($stock, $movementType, $referenceType, $referenceId, $inQty, $inUnitCost, $newQty, $occurredAt, $batchId, $binId, 'AVCO');

        return [
            'stock' => $stock,
            'movement' => $movement,
            'previous_qty' => $oldQty,
            'new_qty' => $newQty,
            'previous_avg_cost' => $oldAvg,
            'new_avg_cost' => $newAvg,
            'cogs_variance' => $cogsVariance,
            'inventory_value_added' => $inventoryValueAdded,
        ];
    }

    /**
     * @return array{stock: BranchProductStock, movement: StockMovement, unit_cost: float, total_cost: float}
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

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $avgCost = (float) $stock->avg_unit_cost;

        if (! $allowNegative && $oldQty < $outQty) {
            throw new \DomainException(sprintf('Insufficient on-hand stock (available: %.4f, requested: %.4f).', $oldQty, $outQty));
        }

        $newQty = round($oldQty - $outQty, 4);
        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
        ])->save();

        $movement = $this->createMovement($stock, $movementType, $referenceType, $referenceId, -$outQty, $avgCost, $newQty, $occurredAt, $batchId, $binId, 'AVCO');

        return [
            'stock' => $stock,
            'movement' => $movement,
            'unit_cost' => $avgCost,
            'total_cost' => round($outQty * $avgCost, 4),
        ];
    }

    /**
     * Reverses a prior inbound receipt at its original unit cost and recalculates remaining moving-average cost.
     *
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
    ): array {
        if ($outQty <= 0.0) {
            throw new \InvalidArgumentException('Inbound reversal quantity must be positive.');
        }
        if ($originalUnitCost < 0.0) {
            throw new \InvalidArgumentException('Original inbound unit cost cannot be negative.');
        }

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $oldAvg = (float) $stock->avg_unit_cost;
        if ($oldQty < $outQty) {
            throw new \DomainException(sprintf('Insufficient on-hand stock (available: %.4f, requested: %.4f).', $oldQty, $outQty));
        }

        $newQty = round($oldQty - $outQty, 4);
        $oldVal = round($oldQty * $oldAvg, 4);
        $reversedCost = round($outQty * $originalUnitCost, 4);
        if ($newQty <= 0.0) {
            $newQty = 0.0;
            $newAvg = round($oldAvg, 4);
            $newVal = 0.0;
        } else {
            $targetVal = round($oldVal - $reversedCost, 4);
            $newAvg = $targetVal <= 0.0 ? 0.0 : round($targetVal / $newQty, 4);
            $newVal = $targetVal <= 0.0 ? 0.0 : round($newQty * $newAvg, 4);
            if ($newVal > $oldVal) {
                $newAvg = floor(($oldVal / $newQty) * 10000) / 10000;
                $newVal = round($newQty * $newAvg, 4);
            }
        }

        $inventoryValueRemoved = round($oldVal - $newVal, 4);
        $valuationVariance = round($reversedCost - $inventoryValueRemoved, 4);
        $movementUnitCost = round($inventoryValueRemoved / $outQty, 4);

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
            'avg_unit_cost' => number_format($newAvg, 4, '.', ''),
        ])->save();

        $movement = $this->createMovement($stock, $movementType, $referenceType, $referenceId, -$outQty, $movementUnitCost, $newQty, $occurredAt, $batchId, $binId, 'AVCO');

        return [
            'stock' => $stock,
            'movement' => $movement,
            'previous_qty' => $oldQty,
            'new_qty' => $newQty,
            'previous_avg_cost' => $oldAvg,
            'new_avg_cost' => $newAvg,
            'inventory_value_removed' => $inventoryValueRemoved,
            'valuation_variance' => $valuationVariance,
        ];
    }

    /**
     * Records a signed Stock Opname adjustment at the branch's current moving average cost.
     *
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
        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $avgCost = (float) $stock->avg_unit_cost;
        $newQty = round($oldQty + $varianceQty, 4);

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
        ])->save();

        $movement = $this->createMovement($stock, 'OPNAME_ADJ', 'STOCK_OPNAME', $referenceId, $varianceQty, $avgCost, $newQty, $occurredAt, $batchId, $binId, 'AVCO');

        return [
            'stock' => $stock,
            'movement' => $movement,
            'unit_cost' => $avgCost,
            'value_delta' => round($varianceQty * $avgCost, 4),
        ];
    }

    /**
     * Records a signed Stock Adjustment / Write-off at the branch's current moving average cost.
     *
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

        $stock = $this->lockOrCreateStock($tenantId, $branchId, $productId);
        $oldQty = (float) $stock->on_hand_qty;
        $avgCost = (float) $stock->avg_unit_cost;
        $newQty = round($oldQty + $qtyDelta, 4);

        if ($qtyDelta < 0.0 && $newQty < 0.0) {
            throw new \DomainException(sprintf('Insufficient on-hand stock for write-off (available: %.4f, adjustment: %.4f).', $oldQty, $qtyDelta));
        }

        $stock->forceFill([
            'on_hand_qty' => number_format($newQty, 4, '.', ''),
        ])->save();

        $movement = $this->createMovement($stock, 'STOCK_ADJ', 'STOCK_ADJUSTMENT', $referenceId, $qtyDelta, $avgCost, $newQty, $occurredAt, $batchId, $binId, 'AVCO');

        return [
            'stock' => $stock,
            'movement' => $movement,
            'unit_cost' => $avgCost,
            'value_delta' => round($qtyDelta * $avgCost, 4),
        ];
    }

    public function lockOrCreateStock(string $tenantId, string $branchId, string $productId): BranchProductStock
    {
        $stock = BranchProductStock::query()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branchId)
            ->where('product_id', $productId)
            ->lockForUpdate()
            ->first();

        if ($stock instanceof BranchProductStock) {
            return $stock;
        }

        return BranchProductStock::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'product_id' => $productId,
            'on_hand_qty' => '0.0000',
            'committed_qty' => '0.0000',
            'in_transit_qty' => '0.0000',
            'avg_unit_cost' => '0.0000',
            'min_reorder_level' => '0.0000',
        ]);
    }

    public function createMovement(
        BranchProductStock $stock,
        string $movementType,
        string $referenceType,
        string $referenceId,
        float $qty,
        float $unitCost,
        float $balanceAfter,
        ?CarbonInterface $occurredAt,
        ?string $batchId = null,
        ?string $binId = null,
        ?string $valuationMethod = null,
    ): StockMovement {
        return StockMovement::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $stock->tenant_id,
            'branch_id' => $stock->branch_id,
            'product_id' => $stock->product_id,
            'batch_id' => $batchId,
            'bin_id' => $binId,
            'movement_type' => $movementType,
            'valuation_method' => $valuationMethod,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'qty' => number_format($qty, 4, '.', ''),
            'unit_cost' => number_format($unitCost, 4, '.', ''),
            'balance_after' => number_format($balanceAfter, 4, '.', ''),
            'occurred_at' => $occurredAt ?? Carbon::now(),
            'is_sample_data' => false,
        ]);
    }
}
