<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Warehouse\BatchAllocationService;

/**
 * Posts inventory movements (STOCK_ADJ) and balanced GL journals when a Stock Adjustment is approved.
 * Must be called inside the Approval decision DB transaction.
 */
final class PostApprovedStockAdjustmentAction
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly BatchAllocationService $batchAllocation,
        private readonly LedgerPostingService $ledger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    public function execute(StockAdjustment $adjustment, User $approver): void
    {
        $adjustment->loadMissing('lines.product');

        $netValueDelta = 0.0;
        $occurredAt = $adjustment->adjustment_date ?? now();

        foreach ($adjustment->lines as $line) {
            $qtyDelta = round((float) $line->qty_delta, 4);
            if (abs($qtyDelta) < 0.0001) {
                continue;
            }

            $product = $line->product;
            $usesBatch = ($product instanceof Product && ($product->track_batches || $product->track_batch_expiry))
                || $line->batch_id !== null
                || $line->batch_number !== null;

            $lineBatchId = $line->batch_id;
            $lineBinId = $line->bin_id;
            $lineBatchNumber = $line->batch_number;

            if ($usesBatch && $qtyDelta > 0.0 && $lineBatchNumber !== null) {
                $stock = $this->valuation->lockOrCreateStock($adjustment->tenant_id, $adjustment->branch_id, $line->product_id);
                $batchRes = $this->batchAllocation->receiveIntoBatch(
                    tenantId: $adjustment->tenant_id,
                    branchId: $adjustment->branch_id,
                    productId: $line->product_id,
                    qty: $qtyDelta,
                    unitCost: (float) $stock->avg_unit_cost,
                    batchNumber: $lineBatchNumber,
                    expiryDate: $line->expiry_date ? (string) $line->expiry_date : null,
                    binId: $lineBinId,
                    sourceType: 'MANUAL',
                    sourceId: $adjustment->id,
                    actorId: $approver->id,
                    notes: "Stock adjustment ({$adjustment->reason_code}) {$adjustment->adjustment_number}",
                );
                $lineBatchId = $batchRes['batch_id'];
                $lineBinId = $batchRes['bin_id'];
            } elseif ($usesBatch && $qtyDelta < 0.0) {
                $allocs = $this->batchAllocation->allocateForTransaction(
                    tenantId: $adjustment->tenant_id,
                    branchId: $adjustment->branch_id,
                    productId: $line->product_id,
                    qty: abs($qtyDelta),
                    referenceType: 'STOCK_ADJUSTMENT',
                    referenceId: $adjustment->id,
                    actorId: $approver->id,
                    strategy: 'FEFO',
                    preferredBatchId: $lineBatchId,
                    preferredBinId: $lineBinId,
                    excludeExpired: strtoupper((string) $adjustment->reason_code) !== 'EXPIRED',
                    allowShortfall: false,
                    notes: "Stock adjustment ({$adjustment->reason_code}) {$adjustment->adjustment_number}",
                );
                $lineBatchId = $allocs[0]['batch_id'] ?? $lineBatchId;
                $lineBinId = $allocs[0]['bin_id'] ?? $lineBinId;
                $lineBatchNumber = $allocs[0]['batch_number'] ?? $lineBatchNumber;
            }

            $res = $this->valuation->recordStockAdjustment(
                tenantId: $adjustment->tenant_id,
                branchId: $adjustment->branch_id,
                productId: $line->product_id,
                qtyDelta: $qtyDelta,
                referenceId: $adjustment->id,
                occurredAt: $occurredAt,
                batchId: $lineBatchId,
                binId: $lineBinId,
            );

            $line->forceFill([
                'batch_id' => $lineBatchId,
                'bin_id' => $lineBinId,
                'batch_number' => $lineBatchNumber,
                'unit_cost' => number_format($res['unit_cost'], 4, '.', ''),
                'value_impact' => number_format($res['value_delta'], 4, '.', ''),
            ])->save();

            $netValueDelta += $res['value_delta'];
        }

        $now = now();
        $adjustment->forceFill([
            'status' => 'APPROVED',
            'approved_by' => $approver->id,
            'approved_at' => $now,
            'total_value_impact' => number_format(round($netValueDelta, 4), 4, '.', ''),
        ])->save();

        $this->notifications->notifyBranchMembers($adjustment->tenant_id, $adjustment->branch_id, [
            'category' => 'INVENTORY',
            'severity' => 'INFO',
            'title' => "Stock Adjustment Disetujui: {$adjustment->adjustment_number}",
            'body' => "Penyesuaian stok ({$adjustment->reason_code}) {$adjustment->adjustment_number} telah dibukukan oleh {$approver->full_name}.",
            'action_url' => '/inventory/adjustments/'.$adjustment->id,
            'target_type' => 'stock_adjustment',
            'target_id' => $adjustment->id,
            'metadata' => [
                'adjustment_number' => $adjustment->adjustment_number,
                'reason_code' => $adjustment->reason_code,
            ],
        ], excludeUserId: $approver->id);

        $absDelta = round(abs($netValueDelta), 4);
        if ($absDelta < 0.0001) {
            return;
        }

        $expenseCoa = match (strtoupper((string) $adjustment->reason_code)) {
            'INTERNAL_USE', 'SAMPLE' => SystemCoaCatalog::OPERATING_EXPENSE,
            default => SystemCoaCatalog::INVENTORY_SHRINKAGE,
        };

        $journalLines = $netValueDelta < 0.0
            ? [
                [
                    'coa_code' => $expenseCoa,
                    'debit' => $absDelta,
                    'memo' => sprintf('Stock adjustment (%s) %s', $adjustment->reason_code, $adjustment->adjustment_number),
                ],
                [
                    'coa_code' => SystemCoaCatalog::INVENTORY,
                    'credit' => $absDelta,
                    'memo' => sprintf('Inventory reduction (%s) %s', $adjustment->reason_code, $adjustment->adjustment_number),
                ],
            ]
            : [
                [
                    'coa_code' => SystemCoaCatalog::INVENTORY,
                    'debit' => $absDelta,
                    'memo' => sprintf('Stock adjustment surplus (%s) %s', $adjustment->reason_code, $adjustment->adjustment_number),
                ],
                [
                    'coa_code' => SystemCoaCatalog::INVENTORY_SHRINKAGE,
                    'credit' => $absDelta,
                    'memo' => sprintf('Inventory shrinkage offset (%s) %s', $adjustment->reason_code, $adjustment->adjustment_number),
                ],
            ];

        $this->ledger->post(
            tenantId: $adjustment->tenant_id,
            branchId: $adjustment->branch_id,
            actorId: $approver->id,
            sourceType: 'STOCK_ADJUSTMENT',
            sourceId: $adjustment->id,
            description: sprintf('Stock Adjustment (%s) %s', $adjustment->reason_code, $adjustment->adjustment_number),
            lines: $journalLines,
            postingDate: $adjustment->adjustment_date ?? $now,
        );
    }
}
