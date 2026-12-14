<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Http\Response as HttpResponse;

/**
 * Builds RFC-4180 CSV exports for Purchase Requisitions and RFQs.
 */
final class PurchasingRequisitionRfqCsvGenerator
{
    public function __construct(
        private readonly CsvExportFormatter $formatter,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $requisitions
     */
    public function requisitionsResponse(array $requisitions, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'pr_number',
            'branch_name',
            'priority',
            'status',
            'department_or_cost_center',
            'needed_by_date',
            'estimated_total',
            'requested_by',
            'approved_by',
            'created_at',
        ]];

        foreach ($requisitions as $pr) {
            $rows[] = [
                $this->formatter->sanitizeCell($pr['pr_number'] ?? ''),
                $this->formatter->sanitizeCell($pr['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($pr['priority'] ?? ''),
                $this->formatter->sanitizeCell($pr['status'] ?? ''),
                $this->formatter->sanitizeCell($pr['department_or_cost_center'] ?? ''),
                $this->formatter->sanitizeCell($pr['needed_by_date'] ?? ''),
                $this->formatter->formatAmount((float) ($pr['estimated_total'] ?? 0)),
                $this->formatter->sanitizeCell($pr['requested_by_name'] ?? ''),
                $this->formatter->sanitizeCell($pr['approved_by_name'] ?? ''),
                $this->formatter->sanitizeCell($pr['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('purchase-requisitions', $branch, $suffix),
        );
    }

    /**
     * @param  list<array<string, mixed>>  $rfqs
     */
    public function rfqsResponse(array $rfqs, ?Branch $branch = null, ?string $suffix = null): HttpResponse
    {
        $rows = [[
            'rfq_number',
            'title',
            'branch_name',
            'pr_number',
            'status',
            'submission_deadline',
            'invited_vendor_count',
            'quoted_vendor_count',
            'awarded_supplier_name',
            'awarded_po_number',
            'created_at',
        ]];

        foreach ($rfqs as $rfq) {
            $rows[] = [
                $this->formatter->sanitizeCell($rfq['rfq_number'] ?? ''),
                $this->formatter->sanitizeCell($rfq['title'] ?? ''),
                $this->formatter->sanitizeCell($rfq['branch_name'] ?? ''),
                $this->formatter->sanitizeCell($rfq['pr_number'] ?? ''),
                $this->formatter->sanitizeCell($rfq['status'] ?? ''),
                $this->formatter->sanitizeCell($rfq['submission_deadline'] ?? ''),
                $this->formatter->sanitizeCell((string) ($rfq['invited_vendor_count'] ?? 0)),
                $this->formatter->sanitizeCell((string) ($rfq['quoted_vendor_count'] ?? 0)),
                $this->formatter->sanitizeCell($rfq['awarded_supplier_name'] ?? ''),
                $this->formatter->sanitizeCell($rfq['awarded_po_number'] ?? ''),
                $this->formatter->sanitizeCell($rfq['created_at'] ?? ''),
            ];
        }

        return $this->formatter->csvResponse(
            $this->formatter->encodeRows($rows),
            $this->formatter->buildFilename('purchase-rfqs', $branch, $suffix),
        );
    }
}
