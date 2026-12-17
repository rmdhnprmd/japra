<?php

declare(strict_types=1);

namespace App\Services\Inventory\Csv;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for products, stock movements, and delivery orders.
 */
final class InventoryCatalogCsvExporter
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $products
     */
    public function productsResponse(array $products, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'sku',
            'name',
            'category_name',
            'barcode',
            'base_uom',
            'is_stock_tracked',
            'on_hand_qty',
            'available_qty',
            'in_transit_qty',
            'avg_unit_cost',
            'sell_price',
            'stock_value',
            'rack_locations',
            'status',
        ]];

        foreach ($products as $p) {
            $isTracked = (bool) ($p['is_stock_tracked'] ?? true);
            $isArchived = ! empty($p['deleted_at']);
            $stocks = is_array($p['stocks'] ?? null) ? $p['stocks'] : [];

            $onHand = 0.0;
            $available = 0.0;
            $inTransit = 0.0;
            $stockValue = 0.0;
            $racks = [];
            $hasLowStock = false;
            $sellPriceOverride = null;

            foreach ($stocks as $s) {
                $sOnHand = (float) ($s['on_hand_qty'] ?? 0);
                $sAvail = (float) ($s['available_qty'] ?? 0);
                $sInTransit = (float) ($s['in_transit_qty'] ?? 0);
                $sAvgCost = (float) ($s['avg_unit_cost'] ?? 0);
                $onHand += $sOnHand;
                $available += $sAvail;
                $inTransit += $sInTransit;
                if ($sOnHand > 0) {
                    $stockValue += $sOnHand * $sAvgCost;
                }
                if (! empty($s['is_low_stock'])) {
                    $hasLowStock = true;
                }
                $rack = trim((string) ($s['rack_location'] ?? ''));
                if ($rack !== '') {
                    $racks[$rack] = true;
                }
                if (count($stocks) === 1 && isset($s['branch_sell_price_override']) && $s['branch_sell_price_override'] !== null) {
                    $sellPriceOverride = (float) $s['branch_sell_price_override'];
                }
            }

            $avgUnitCost = $onHand > 0
                ? ($stockValue / $onHand)
                : (count($stocks) > 0 ? (float) ($stocks[0]['avg_unit_cost'] ?? 0) : 0.0);
            $sellPrice = $sellPriceOverride ?? (float) ($p['default_sell_price'] ?? 0);

            if ($isArchived) {
                $status = 'ARCHIVED';
            } elseif (! $isTracked) {
                $status = 'NON_STOCK';
            } elseif ($onHand <= 0) {
                $status = 'OUT_OF_STOCK';
            } elseif ($hasLowStock) {
                $status = 'LOW_STOCK';
            } else {
                $status = 'HEALTHY';
            }

            $rows[] = [
                $this->formatter->sanitizeCell($p['sku'] ?? ''),
                $this->formatter->sanitizeCell($p['name'] ?? ''),
                $this->formatter->sanitizeCell($p['category_name'] ?? ''),
                $this->formatter->sanitizeCell($p['barcode'] ?? ''),
                $this->formatter->sanitizeCell($p['base_uom'] ?? ''),
                $isTracked ? 'YES' : 'NO',
                $this->formatter->formatAmount($onHand),
                $this->formatter->formatAmount($available),
                $this->formatter->formatAmount($inTransit),
                $this->formatter->formatAmount($avgUnitCost),
                $this->formatter->formatAmount($sellPrice),
                $this->formatter->formatAmount($stockValue),
                $this->formatter->sanitizeCell(implode(', ', array_keys($racks))),
                $this->formatter->sanitizeCell($status),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('products', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $movements
     */
    public function movementsResponse(array $movements, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'occurred_at',
            'branch_code',
            'branch_name',
            'sku',
            'product_name',
            'base_uom',
            'movement_type',
            'reference_type',
            'reference_id',
            'qty',
            'unit_cost',
            'balance_after',
        ]];

        foreach ($movements as $m) {
            $rows[] = [
                $this->formatter->sanitizeCell($m['occurred_at'] ?? ''),
                $this->formatter->sanitizeCell($m['branch_code'] ?? ''),
                $this->formatter->sanitizeCell($m['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($m['sku'] ?? ''),
                $this->formatter->sanitizeCell($m['product_name'] ?? ''),
                $this->formatter->sanitizeCell($m['base_uom'] ?? ''),
                $this->formatter->sanitizeCell($m['movement_type'] ?? ''),
                $this->formatter->sanitizeCell($m['reference_type'] ?? ''),
                $this->formatter->sanitizeCell($m['reference_id'] ?? ''),
                $this->formatter->formatAmount((float) ($m['qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($m['unit_cost'] ?? 0)),
                $this->formatter->formatAmount((float) ($m['balance_after'] ?? 0)),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('stock-movements', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $orders
     */
    public function deliveryOrdersResponse(array $orders, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'do_number',
            'so_number',
            'branch_name',
            'customer_name',
            'status',
            'courier_name',
            'tracking_number',
            'dispatched_by',
            'dispatched_at',
            'requested_qty',
            'dispatched_qty',
            'backorder_qty',
        ]];

        foreach ($orders as $do) {
            $lines = is_array($do['lines'] ?? null) ? $do['lines'] : [];
            $requestedQty = 0.0;
            $dispatchedQty = 0.0;
            $backorderQty = 0.0;
            foreach ($lines as $line) {
                $requestedQty += (float) ($line['requested_qty'] ?? 0);
                $dispatchedQty += (float) ($line['dispatched_qty'] ?? 0);
                $backorderQty += (float) ($line['backorder_qty'] ?? 0);
            }

            $rows[] = [
                $this->formatter->sanitizeCell($do['do_number'] ?? ''),
                $this->formatter->sanitizeCell($do['so_number'] ?? ''),
                $this->formatter->sanitizeCell($do['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($do['customer_name'] ?? ''),
                $this->formatter->sanitizeCell($do['status'] ?? ''),
                $this->formatter->sanitizeCell($do['courier_name'] ?? ''),
                $this->formatter->sanitizeCell($do['tracking_number'] ?? ''),
                $this->formatter->sanitizeCell($do['dispatched_by_name'] ?? ''),
                $this->formatter->sanitizeCell($do['dispatched_at'] ?? ''),
                $this->formatter->formatAmount($requestedQty),
                $this->formatter->formatAmount($dispatchedQty),
                $this->formatter->formatAmount($backorderQty),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('delivery-orders', $branch, $suffix),
        );
    }
}
