<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\SalesOrder;
use App\Models\SalesOrderLine;
use App\Services\Inventory\MovingAverageValuationService;
use Illuminate\Support\Collection;

/**
 * Reserves and releases Sales Order committed_qty inventory locks in deterministic product order.
 */
final class SalesOrderStockCoordinator
{
    public function __construct(
        private readonly MovingAverageValuationService $valuation,
    ) {}

    public function reserveCommittedStock(string $tenantId, string $branchId, SalesOrder $so): void
    {
        foreach ($this->sortedLines($so) as $line) {
            $baseQty = round((float) $line->ordered_qty * (float) $line->conversion_to_base, 4);
            $stock = $this->valuation->lockOrCreateStock($tenantId, $branchId, $line->product_id);
            $available = round((float) $stock->on_hand_qty - (float) $stock->committed_qty, 4);

            if ($available + 0.0001 < $baseQty) {
                throw new \DomainException(sprintf(
                    'Insufficient available stock to reserve Sales Order (available: %.4f, requested: %.4f).',
                    $available,
                    $baseQty,
                ));
            }

            $stock->forceFill([
                'committed_qty' => number_format(round((float) $stock->committed_qty + $baseQty, 4), 4, '.', ''),
            ])->save();
        }
    }

    public function releaseCommittedStock(SalesOrder $so): void
    {
        $so->loadMissing('lines');

        foreach ($this->sortedLines($so) as $line) {
            $remainingQty = max(0.0, (float) $line->ordered_qty - (float) $line->delivered_qty);
            $baseToRelease = round($remainingQty * (float) $line->conversion_to_base, 4);
            if ($baseToRelease <= 0.0) {
                continue;
            }

            $stock = $this->valuation->lockOrCreateStock($so->tenant_id, $so->branch_id, $line->product_id);
            $newCommitted = max(0.0, round((float) $stock->committed_qty - $baseToRelease, 4));
            $stock->forceFill(['committed_qty' => number_format($newCommitted, 4, '.', '')])->save();
        }
    }

    /**
     * Always acquire stock row locks in ascending product_id order to prevent cross-order deadlocks.
     *
     * @return Collection<int, SalesOrderLine>
     */
    private function sortedLines(SalesOrder $so): Collection
    {
        return $so->lines
            ->sortBy(static fn (SalesOrderLine $line): string => (string) $line->product_id)
            ->values();
    }
}
