<?php

declare(strict_types=1);

namespace App\Services\Inventory\Csv;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for branch transfers, stock opnames, bins, batches, and expiry alerts.
 */
final class InventoryWarehouseCsvExporter
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $transfers
     */
    public function transfersResponse(array $transfers, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'transfer_number',
            'transfer_scope',
            'status',
            'origin_branch_name',
            'destination_branch_name',
            'line_count',
            'requested_qty',
            'dispatched_qty',
            'received_qty',
            'dispatched_by',
            'dispatched_at',
            'received_by',
            'received_at',
            'created_at',
        ]];

        foreach ($transfers as $t) {
            $lines = is_array($t['lines'] ?? null) ? $t['lines'] : [];
            $requestedQty = 0.0;
            $dispatchedQty = 0.0;
            $receivedQty = 0.0;
            foreach ($lines as $line) {
                $requestedQty += (float) ($line['requested_qty'] ?? 0);
                $dispatchedQty += (float) ($line['dispatched_qty'] ?? 0);
                $receivedQty += (float) ($line['received_qty'] ?? 0);
            }

            $rows[] = [
                $this->formatter->sanitizeCell($t['transfer_number'] ?? ''),
                $this->formatter->sanitizeCell($t['transfer_scope'] ?? ''),
                $this->formatter->sanitizeCell($t['status'] ?? ''),
                $this->formatter->sanitizeCell($t['origin_branch_name'] ?? ''),
                $this->formatter->sanitizeCell($t['destination_branch_name'] ?? ''),
                $this->formatter->sanitizeCell((string) count($lines)),
                $this->formatter->formatAmount($requestedQty),
                $this->formatter->formatAmount($dispatchedQty),
                $this->formatter->formatAmount($receivedQty),
                $this->formatter->sanitizeCell($t['dispatched_by_name'] ?? ''),
                $this->formatter->sanitizeCell($t['dispatched_at'] ?? ''),
                $this->formatter->sanitizeCell($t['received_by_name'] ?? ''),
                $this->formatter->sanitizeCell($t['received_at'] ?? ''),
                $this->formatter->sanitizeCell($t['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('branch-transfers', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $opnames
     */
    public function opnamesResponse(array $opnames, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'opname_number',
            'branch_name',
            'status',
            'line_count',
            'variance_value',
            'created_by',
            'approved_by',
            'started_at',
            'submitted_at',
            'notes',
        ]];

        foreach ($opnames as $o) {
            $lines = is_array($o['lines'] ?? null) ? $o['lines'] : [];
            $varianceValue = 0.0;
            foreach ($lines as $line) {
                $varianceValue += (float) ($line['variance_value'] ?? 0);
            }

            $rows[] = [
                $this->formatter->sanitizeCell($o['opname_number'] ?? ''),
                $this->formatter->sanitizeCell($o['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($o['status'] ?? ''),
                $this->formatter->sanitizeCell((string) count($lines)),
                $this->formatter->formatAmount($varianceValue),
                $this->formatter->sanitizeCell($o['created_by_name'] ?? ''),
                $this->formatter->sanitizeCell($o['approved_by_name'] ?? ''),
                $this->formatter->sanitizeCell($o['started_at'] ?? ''),
                $this->formatter->sanitizeCell($o['submitted_at'] ?? ''),
                $this->formatter->sanitizeCell($o['notes'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('stock-opnames', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $bins
     */
    public function warehouseBinsResponse(array $bins, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'bin_code',
            'name',
            'branch_name',
            'zone',
            'aisle',
            'rack',
            'level',
            'capacity_qty',
            'total_qty_on_hand',
            'active_batch_count',
            'status',
        ]];

        foreach ($bins as $b) {
            $rows[] = [
                $this->formatter->sanitizeCell($b['bin_code'] ?? ''),
                $this->formatter->sanitizeCell($b['name'] ?? ''),
                $this->formatter->sanitizeCell($b['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($b['zone'] ?? ''),
                $this->formatter->sanitizeCell($b['aisle'] ?? ''),
                $this->formatter->sanitizeCell($b['rack'] ?? ''),
                $this->formatter->sanitizeCell($b['level'] ?? ''),
                $b['capacity_qty'] !== null ? $this->formatter->formatAmount((float) $b['capacity_qty']) : '',
                $this->formatter->formatAmount((float) ($b['total_qty_on_hand'] ?? 0)),
                $this->formatter->sanitizeCell((string) ($b['active_batch_count'] ?? 0)),
                $this->formatter->sanitizeCell(! empty($b['is_active']) ? 'ACTIVE' : 'INACTIVE'),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('warehouse-bins', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $batches
     */
    public function warehouseBatchesResponse(array $batches, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'batch_number',
            'product_sku',
            'product_name',
            'branch_name',
            'bin_code',
            'status',
            'qty_on_hand',
            'unit_cost',
            'manufactured_date',
            'expiry_date',
            'source_type',
        ]];

        foreach ($batches as $b) {
            $rows[] = [
                $this->formatter->sanitizeCell($b['batch_number'] ?? ''),
                $this->formatter->sanitizeCell($b['product_sku'] ?? ''),
                $this->formatter->sanitizeCell($b['product_name'] ?? ''),
                $this->formatter->sanitizeCell($b['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($b['bin_code'] ?? ''),
                $this->formatter->sanitizeCell($b['status'] ?? ''),
                $this->formatter->formatAmount((float) ($b['qty_on_hand'] ?? 0)),
                $this->formatter->formatAmount((float) ($b['unit_cost'] ?? 0)),
                $this->formatter->sanitizeCell($b['manufactured_date'] ?? ''),
                $this->formatter->sanitizeCell($b['expiry_date'] ?? ''),
                $this->formatter->sanitizeCell($b['source_type'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('warehouse-batches', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $alerts
     */
    public function warehouseExpiryAlertsResponse(array $alerts, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'batch_number',
            'product_sku',
            'product_name',
            'branch_name',
            'bin_code',
            'qty_on_hand',
            'expiry_date',
            'days_until_expiry',
            'severity',
            'status',
        ]];

        foreach ($alerts as $a) {
            $rows[] = [
                $this->formatter->sanitizeCell($a['batch_number'] ?? ''),
                $this->formatter->sanitizeCell($a['product_sku'] ?? ''),
                $this->formatter->sanitizeCell($a['product_name'] ?? ''),
                $this->formatter->sanitizeCell($a['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($a['bin_code'] ?? ''),
                $this->formatter->formatAmount((float) ($a['qty_on_hand'] ?? 0)),
                $this->formatter->sanitizeCell($a['expiry_date'] ?? ''),
                $this->formatter->sanitizeCell((string) ($a['days_remaining'] ?? 0)),
                $this->formatter->sanitizeCell($a['severity'] ?? ''),
                $this->formatter->sanitizeCell($a['status'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('warehouse-expiry-alerts', $branch, $suffix),
        );
    }
}
