<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseRfq;
use App\Models\PurchaseRfqLine;
use App\Models\PurchaseRfqVendor;

/**
 * Builds side-by-side vendor quote comparison matrix for an RFQ.
 */
final class PurchaseRfqComparisonService
{
    /**
     * @return array<string, mixed>
     */
    public function build(PurchaseRfq $rfq): array
    {
        $rfq->loadMissing([
            'lines.product:id,sku,name,base_uom',
            'vendors.supplier:id,code,name,pic_name',
            'vendors.lineQuotes',
        ]);

        $quotedVendors = $rfq->vendors
            ->filter(static fn (PurchaseRfqVendor $v): bool => in_array($v->quote_status, ['QUOTED', 'AWARDED'], true) && $v->quoted_total !== null)
            ->sortBy([
                static fn (PurchaseRfqVendor $a, PurchaseRfqVendor $b): int => (float) $a->quoted_total <=> (float) $b->quoted_total,
                static fn (PurchaseRfqVendor $a, PurchaseRfqVendor $b): int => ($a->lead_time_days ?? PHP_INT_MAX) <=> ($b->lead_time_days ?? PHP_INT_MAX),
            ])
            ->values();

        $lowestTotalVendor = $quotedVendors->first();
        $lowestTotalVendorId = $lowestTotalVendor?->id;
        $lowestTotalSupplierId = $lowestTotalVendor?->supplier_id;
        $lowestQuotedTotal = $lowestTotalVendor !== null ? (float) $lowestTotalVendor->quoted_total : null;

        $leadTimes = $rfq->vendors
            ->filter(static fn (PurchaseRfqVendor $v): bool => in_array($v->quote_status, ['QUOTED', 'AWARDED'], true) && $v->lead_time_days !== null)
            ->pluck('lead_time_days');
        $bestLeadTimeDays = $leadTimes->isNotEmpty() ? (int) $leadTimes->min() : null;

        $rankedVendors = $quotedVendors->values()->map(static function (PurchaseRfqVendor $v, int $idx) use ($lowestQuotedTotal): array {
            $total = (float) $v->quoted_total;
            $delta = $lowestQuotedTotal !== null ? round($total - $lowestQuotedTotal, 4) : 0.0;

            return [
                'rank' => $idx + 1,
                'rfq_vendor_id' => $v->id,
                'supplier_id' => $v->supplier_id,
                'supplier_code' => $v->supplier?->code,
                'supplier_name' => $v->supplier?->name,
                'quote_status' => $v->quote_status,
                'quote_reference' => $v->quote_reference,
                'quoted_total' => $total,
                'delta_from_lowest' => $delta,
                'lead_time_days' => $v->lead_time_days,
                'valid_until' => $v->valid_until?->toDateString(),
            ];
        })->all();

        // Map quotes by vendor_id => line_id => quote row
        $quoteMatrix = [];
        foreach ($rfq->vendors as $vendor) {
            foreach ($vendor->lineQuotes as $q) {
                $quoteMatrix[$vendor->id][$q->purchase_rfq_line_id] = $q;
            }
        }

        $lineComparisons = $rfq->lines->map(function (PurchaseRfqLine $line) use ($rfq, $quoteMatrix): array {
            $targetPrice = $line->target_unit_price !== null ? (float) $line->target_unit_price : null;
            $lowestUnitPrice = null;
            $lowestVendorId = null;
            $lowestSupplierId = null;
            $vendorOffers = [];

            foreach ($rfq->vendors as $vendor) {
                $q = $quoteMatrix[$vendor->id][$line->id] ?? null;
                $unitPrice = $q !== null ? (float) $q->quoted_unit_price : null;
                $lineTotal = $q !== null ? (float) $q->quoted_line_total : null;

                if ($unitPrice !== null && in_array($vendor->quote_status, ['QUOTED', 'AWARDED'], true)) {
                    if ($lowestUnitPrice === null || $unitPrice < $lowestUnitPrice) {
                        $lowestUnitPrice = $unitPrice;
                        $lowestVendorId = $vendor->id;
                        $lowestSupplierId = $vendor->supplier_id;
                    }
                }

                $varianceVsTarget = ($unitPrice !== null && $targetPrice !== null)
                    ? round($unitPrice - $targetPrice, 4)
                    : null;

                $vendorOffers[] = [
                    'rfq_vendor_id' => $vendor->id,
                    'supplier_id' => $vendor->supplier_id,
                    'supplier_name' => $vendor->supplier?->name,
                    'quote_status' => $vendor->quote_status,
                    'quoted_unit_price' => $unitPrice,
                    'quoted_line_total' => $lineTotal,
                    'variance_vs_target' => $varianceVsTarget,
                    'notes' => $q?->notes,
                ];
            }

            return [
                'rfq_line_id' => $line->id,
                'product_id' => $line->product_id,
                'sku' => $line->product?->sku,
                'product_name' => $line->product?->name,
                'base_uom' => $line->product?->base_uom,
                'qty_requested' => (float) $line->qty_requested,
                'target_unit_price' => $targetPrice,
                'lowest_unit_price' => $lowestUnitPrice,
                'lowest_vendor_id' => $lowestVendorId,
                'lowest_supplier_id' => $lowestSupplierId,
                'vendor_offers' => $vendorOffers,
            ];
        })->values()->all();

        return [
            'quoted_vendor_count' => $quotedVendors->count(),
            'invited_vendor_count' => $rfq->vendors->count(),
            'lowest_total_vendor_id' => $lowestTotalVendorId,
            'lowest_total_supplier_id' => $lowestTotalSupplierId,
            'lowest_quoted_total' => $lowestQuotedTotal,
            'best_lead_time_days' => $bestLeadTimeDays,
            'ranked_vendors' => $rankedVendors,
            'lines' => $lineComparisons,
        ];
    }
}
