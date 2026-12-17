<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\Product;
use App\Models\StockAdjustmentLine;
use App\Models\Tenant;
use App\Services\Warehouse\BatchAllocationService;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Validates Stock Adjustment reason codes & SKU delta lines and replaces persisted lines.
 */
final class StockAdjustmentLineValidator
{
    public const REASON_CODES = [
        'DAMAGED',
        'EXPIRED',
        'SHRINKAGE',
        'INTERNAL_USE',
        'SAMPLE',
        'FOUND',
    ];

    public function __construct(
        private readonly BatchAllocationService $batchAllocation,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, prepared_lines: list<array{product_id: string, qty_delta: float, unit_cost: float, value_impact: float, notes: ?string}>, total_value_impact: float}|array{ok: false, status: int, error: string, message: string}
     */
    public function validateReasonAndLines(Tenant $tenant, Branch $branch, string $reasonCode, array $lines): array
    {
        if (! in_array($reasonCode, self::REASON_CODES, true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_REASON_CODE',
                'message' => 'Unsupported stock adjustment reason code.',
            ];
        }

        if ($lines === []) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'ADJUSTMENT_EMPTY_LINES',
                'message' => 'At least one SKU adjustment line is required.',
            ];
        }

        $productIds = array_values(array_unique(array_map(
            static fn (array $l): string => (string) ($l['product_id'] ?? ''),
            $lines,
        )));

        $products = Product::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('id', $productIds)
            ->get(['id', 'sku', 'name', 'is_stock_tracked', 'track_batches', 'track_batch_expiry', 'use_bins'])
            ->keyBy('id');

        $stocks = BranchProductStock::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('product_id', $productIds)
            ->get()
            ->keyBy('product_id');

        $isFound = $reasonCode === 'FOUND';
        $seenProducts = [];
        $prepared = [];
        $totalValueImpact = 0.0;

        foreach ($lines as $line) {
            $productId = (string) ($line['product_id'] ?? '');
            if (isset($seenProducts[$productId])) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'DUPLICATE_PRODUCT_LINE',
                    'message' => 'Each product can only appear once per stock adjustment.',
                ];
            }
            $seenProducts[$productId] = true;

            $product = $products->get($productId);
            if (! $product instanceof Product || ! $product->is_stock_tracked) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PRODUCT_NOT_STOCK_TRACKED',
                    'message' => 'All adjusted items must be active stock-tracked products.',
                ];
            }

            $qtyDelta = round((float) ($line['qty_delta'] ?? 0), 4);
            if (abs($qtyDelta) < 0.0001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'ZERO_QTY_DELTA',
                    'message' => 'Adjustment quantity delta must be non-zero.',
                ];
            }

            if ($isFound && $qtyDelta <= 0.0) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'FOUND_REQUIRES_POSITIVE_DELTA',
                    'message' => 'Reason code FOUND requires a positive quantity delta.',
                ];
            }

            if (! $isFound && $qtyDelta >= 0.0) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'WRITEOFF_REQUIRES_NEGATIVE_DELTA',
                    'message' => sprintf('Reason code %s requires a negative quantity delta.', $reasonCode),
                ];
            }

            $stock = $stocks->get($productId);
            $onHand = $stock instanceof BranchProductStock ? (float) $stock->on_hand_qty : 0.0;
            $unitCost = $stock instanceof BranchProductStock ? (float) $stock->avg_unit_cost : 0.0;

            if ($qtyDelta < 0.0 && $onHand + $qtyDelta < -0.00001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INSUFFICIENT_STOCK_FOR_ADJUSTMENT',
                    'message' => sprintf(
                        'Insufficient on-hand stock for %s (%s): available %.4f, adjustment %.4f.',
                        $product->name,
                        $product->sku,
                        $onHand,
                        $qtyDelta,
                    ),
                ];
            }

            $batchId = isset($line['batch_id']) && trim((string) $line['batch_id']) !== '' ? trim((string) $line['batch_id']) : null;
            $binId = isset($line['bin_id']) && trim((string) $line['bin_id']) !== '' ? trim((string) $line['bin_id']) : null;
            $batchNo = isset($line['batch_number']) && trim((string) $line['batch_number']) !== '' ? strtoupper(trim((string) $line['batch_number'])) : null;
            $expiryDate = isset($line['expiry_date']) && trim((string) $line['expiry_date']) !== '' ? trim((string) $line['expiry_date']) : null;

            if ($binId !== null) {
                try {
                    $this->batchAllocation->assertValidBranchBin($tenant->id, $branch->id, $binId);
                } catch (\InvalidArgumentException $e) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_WAREHOUSE_BIN',
                        'message' => $e->getMessage(),
                    ];
                }
            } elseif (($branch->use_bins || $product->use_bins) && $qtyDelta > 0.0) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BIN_REQUIRED',
                    'message' => sprintf('Target bin_id is required for positive adjustment on %s.', $product->sku),
                ];
            }

            if ($qtyDelta > 0.0 && ($product->track_batches || $product->track_batch_expiry) && $batchNo === null && $batchId === null) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BATCH_INFO_REQUIRED',
                    'message' => sprintf('Batch number is required for positive adjustment on %s.', $product->sku),
                ];
            }

            $valueImpact = round($qtyDelta * $unitCost, 4);
            $totalValueImpact += $valueImpact;

            $prepared[] = [
                'product_id' => $productId,
                'batch_id' => $batchId,
                'bin_id' => $binId,
                'batch_number' => $batchNo,
                'expiry_date' => $expiryDate,
                'qty_delta' => $qtyDelta,
                'unit_cost' => $unitCost,
                'value_impact' => $valueImpact,
                'notes' => isset($line['notes']) ? (string) $line['notes'] : null,
            ];
        }

        return [
            'ok' => true,
            'prepared_lines' => $prepared,
            'total_value_impact' => round($totalValueImpact, 4),
        ];
    }

    /**
     * @param  list<array{product_id: string, qty_delta: float, unit_cost: float, value_impact: float, notes: ?string}>  $lines
     */
    public function replaceLines(string $tenantId, string $adjustmentId, array $lines): void
    {
        StockAdjustmentLine::query()
            ->where('tenant_id', $tenantId)
            ->where('stock_adjustment_id', $adjustmentId)
            ->delete();

        foreach ($lines as $line) {
            StockAdjustmentLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'stock_adjustment_id' => $adjustmentId,
                'product_id' => $line['product_id'],
                'batch_id' => $line['batch_id'],
                'bin_id' => $line['bin_id'],
                'batch_number' => $line['batch_number'],
                'expiry_date' => $line['expiry_date'],
                'qty_delta' => number_format($line['qty_delta'], 4, '.', ''),
                'unit_cost' => number_format($line['unit_cost'], 4, '.', ''),
                'value_impact' => number_format($line['value_impact'], 4, '.', ''),
                'notes' => $line['notes'],
            ]);
        }
    }
}
