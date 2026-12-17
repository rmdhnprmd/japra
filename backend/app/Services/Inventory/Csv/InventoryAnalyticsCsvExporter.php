<?php

declare(strict_types=1);

namespace App\Services\Inventory\Csv;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for stock adjustments, replenishment, valuation, and stock aging.
 */
final class InventoryAnalyticsCsvExporter
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $adjustments
     */
    public function adjustmentsResponse(array $adjustments, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'adjustment_number',
            'adjustment_date',
            'branch_name',
            'reason_code',
            'status',
            'line_count',
            'total_value_impact',
            'created_by',
            'approved_by',
            'notes',
        ]];

        foreach ($adjustments as $adj) {
            $lines = is_array($adj['lines'] ?? null) ? $adj['lines'] : [];
            $rows[] = [
                $this->formatter->sanitizeCell($adj['adjustment_number'] ?? ''),
                $this->formatter->sanitizeCell($adj['adjustment_date'] ?? ''),
                $this->formatter->sanitizeCell($adj['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($adj['reason_code'] ?? ''),
                $this->formatter->sanitizeCell($adj['status'] ?? ''),
                (string) count($lines),
                $this->formatter->formatAmount((float) ($adj['total_value_impact'] ?? 0)),
                $this->formatter->sanitizeCell($adj['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($adj['approved_by_name'] ?? ''),
                $this->formatter->sanitizeCell($adj['notes'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('stock-adjustments', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function replenishmentResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'branch_name',
            'sku',
            'product_name',
            'base_uom',
            'on_hand_qty',
            'committed_qty',
            'available_qty',
            'min_reorder_level',
            'incoming_po_qty',
            'incoming_transfer_qty',
            'projected_qty',
            'shortfall_qty',
            'suggested_order_qty',
            'preferred_supplier',
            'status',
        ]];

        foreach ($items as $item) {
            $rows[] = [
                $this->formatter->sanitizeCell($item['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($item['sku'] ?? ''),
                $this->formatter->sanitizeCell($item['product_name'] ?? ''),
                $this->formatter->sanitizeCell($item['base_uom'] ?? ''),
                $this->formatter->formatAmount((float) ($item['on_hand_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['committed_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['available_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['min_reorder_level'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['incoming_po_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['incoming_transfer_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['projected_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['shortfall_qty'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['suggested_order_qty'] ?? 0)),
                $this->formatter->sanitizeCell($item['preferred_supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($item['status'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('replenishment-suggestions', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function valuationResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'branch_name',
            'sku',
            'product_name',
            'category_name',
            'base_uom',
            'qty_on_hand',
            'avg_unit_cost',
            'total_value',
        ]];

        foreach ($items as $item) {
            $rows[] = [
                $this->formatter->sanitizeCell($item['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($item['sku'] ?? ''),
                $this->formatter->sanitizeCell($item['product_name'] ?? ''),
                $this->formatter->sanitizeCell($item['category_name'] ?? ''),
                $this->formatter->sanitizeCell($item['base_uom'] ?? ''),
                $this->formatter->formatAmount((float) ($item['qty_on_hand'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['avg_unit_cost'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['total_value'] ?? 0)),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('inventory-valuation', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $items
     */
    public function agingResponse(array $items, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'branch_name',
            'sku',
            'product_name',
            'category_name',
            'base_uom',
            'qty_on_hand',
            'avg_unit_cost',
            'total_value',
            'last_inbound_at',
            'last_outbound_at',
            'age_days',
            'bucket',
        ]];

        foreach ($items as $item) {
            $rows[] = [
                $this->formatter->sanitizeCell($item['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($item['sku'] ?? ''),
                $this->formatter->sanitizeCell($item['product_name'] ?? ''),
                $this->formatter->sanitizeCell($item['category_name'] ?? ''),
                $this->formatter->sanitizeCell($item['base_uom'] ?? ''),
                $this->formatter->formatAmount((float) ($item['qty_on_hand'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['avg_unit_cost'] ?? 0)),
                $this->formatter->formatAmount((float) ($item['total_value'] ?? 0)),
                $this->formatter->sanitizeCell($item['last_inbound_at'] ?? ''),
                $this->formatter->sanitizeCell($item['last_outbound_at'] ?? ''),
                (string) ($item['age_days'] ?? 0),
                $this->formatter->sanitizeCell($item['bucket_label'] ?? $item['bucket'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('stock-aging', $branch, $suffix),
        );
    }
}
