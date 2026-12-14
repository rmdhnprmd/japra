<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\Branch;
use App\Services\Shared\CsvExportFormatter;

/**
 * Generates RFC-4180 CSV exports (with UTF-8 BOM and formula-injection protection)
 * for AP Bills, COA Directory, Employee Shortage Claims, and Inter-branch Consolidation.
 */
final class FinanceExportCsvGenerator
{
    private readonly CsvExportFormatter $formatter;

    public function __construct(?CsvExportFormatter $formatter = null)
    {
        $this->formatter = $formatter ?? new CsvExportFormatter;
    }

    /**
     * @param  list<array<string, mixed>>  $bills
     */
    public function generateApBills(array $bills): string
    {
        $rows = [[
            'bill_number',
            'branch_name',
            'supplier_name',
            'po_number',
            'vendor_invoice_no',
            'tax_invoice_no',
            'status',
            'due_date',
            'total_amount',
            'paid_amount',
            'remaining_balance',
            'sod_path',
            'last_payment_reference',
            'verified_by',
            'approved_by',
            'paid_by',
        ]];

        foreach ($bills as $bill) {
            $rows[] = [
                $this->sanitizeCell($bill['bill_number'] ?? ''),
                $this->sanitizeCell($bill['branch_name'] ?? ''),
                $this->sanitizeCell($bill['supplier_name'] ?? ''),
                $this->sanitizeCell($bill['po_number'] ?? ''),
                $this->sanitizeCell($bill['vendor_invoice_no'] ?? ''),
                $this->sanitizeCell($bill['tax_invoice_no'] ?? ''),
                $this->sanitizeCell($bill['status'] ?? ''),
                $this->sanitizeCell($bill['due_date'] ?? ''),
                $this->formatAmount((float) ($bill['total_amount'] ?? 0.0)),
                $this->formatAmount((float) ($bill['paid_amount'] ?? 0.0)),
                $this->formatAmount((float) ($bill['remaining_balance'] ?? 0.0)),
                $this->sanitizeCell($bill['sod_path'] ?? ''),
                $this->sanitizeCell($bill['last_payment_reference'] ?? ''),
                $this->sanitizeCell($bill['verified_by_name'] ?? ''),
                $this->sanitizeCell($bill['approved_by_name'] ?? ''),
                $this->sanitizeCell($bill['paid_by_name'] ?? ''),
            ];
        }

        return $this->encodeRows($rows);
    }

    /**
     * @param  list<array<string, mixed>>  $accounts
     */
    public function generateCoaDirectory(array $accounts): string
    {
        $rows = [[
            'code',
            'name',
            'account_type',
            'scope',
            'is_system_account',
            'is_interbranch_clearing',
            'status',
            'is_used',
        ]];

        foreach ($accounts as $acc) {
            $scope = ! empty($acc['branch_id']) ? 'BRANCH' : 'TENANT';
            $status = ! empty($acc['is_active']) ? 'ACTIVE' : 'ARCHIVED';

            $rows[] = [
                $this->sanitizeCell($acc['code'] ?? ''),
                $this->sanitizeCell($acc['name'] ?? ''),
                $this->sanitizeCell($acc['account_type'] ?? ''),
                $scope,
                ! empty($acc['is_system_account']) ? 'YES' : 'NO',
                ! empty($acc['is_interbranch_clearing']) ? 'YES' : 'NO',
                $status,
                ! empty($acc['is_used']) ? 'YES' : 'NO',
            ];
        }

        return $this->encodeRows($rows);
    }

    /**
     * @param  list<array<string, mixed>>  $claims
     */
    public function generateShortageClaims(array $claims): string
    {
        $rows = [[
            'claim_id',
            'branch_name',
            'employee_name',
            'source_type',
            'source_reference_id',
            'total_claim_amount',
            'deducted_amount',
            'remaining_balance',
            'status',
            'settlement_method',
            'resolved_by',
            'resolved_at',
            'resolution_notes',
        ]];

        foreach ($claims as $claim) {
            $rows[] = [
                $this->sanitizeCell($claim['id'] ?? ''),
                $this->sanitizeCell($claim['branch_name'] ?? ''),
                $this->sanitizeCell($claim['employee_name'] ?? ''),
                $this->sanitizeCell($claim['source_type'] ?? ''),
                $this->sanitizeCell($claim['source_reference_id'] ?? ''),
                $this->formatAmount((float) ($claim['total_claim_amount'] ?? 0.0)),
                $this->formatAmount((float) ($claim['deducted_amount'] ?? 0.0)),
                $this->formatAmount((float) ($claim['remaining_balance'] ?? 0.0)),
                $this->sanitizeCell($claim['status'] ?? ''),
                $this->sanitizeCell($claim['settlement_method'] ?? ''),
                $this->sanitizeCell($claim['resolved_by_name'] ?? ''),
                $this->sanitizeCell($claim['resolved_at'] ?? ''),
                $this->sanitizeCell($claim['resolution_notes'] ?? ''),
            ];
        }

        return $this->encodeRows($rows);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateConsolidation(array $report): string
    {
        $summary = is_array($report['consolidated_summary'] ?? null) ? $report['consolidated_summary'] : [];
        $branches = is_array($report['branches'] ?? null) ? $report['branches'] : [];
        $eliminated = is_array($report['eliminated_interbranch_accounts'] ?? null)
            ? $report['eliminated_interbranch_accounts']
            : [];

        $rows = [[
            'section',
            'label_or_branch',
            'code',
            'revenue_or_debit',
            'cogs_or_credit',
            'expenses',
            'net_profit',
            'total_assets',
            'total_liabilities',
        ]];

        $metaRows = [
            ['Presentation Currency', (string) ($report['presentation_currency'] ?? 'IDR')],
            ['Translation Rate IDR/Unit', $this->formatAmount((float) ($report['idr_per_presentation_unit'] ?? 1.0))],
            ['Date From', (string) ($report['date_from'] ?? 'All')],
            ['Date To', (string) ($report['date_to'] ?? 'All')],
            ['Branch Count', (string) ($report['branch_count'] ?? count($branches))],
            ['Trial Balance Balanced', ! empty($summary['trial_balance_is_balanced']) ? 'YES' : 'NO'],
        ];

        foreach ($metaRows as [$label, $value]) {
            $rows[] = ['META', $this->sanitizeCell($label), $this->sanitizeCell($value), '', '', '', '', '', ''];
        }

        $rows[] = [
            'SUMMARY',
            'Consolidated Totals',
            '',
            $this->formatAmount((float) ($summary['total_revenue'] ?? 0.0)),
            $this->formatAmount((float) ($summary['total_cogs'] ?? 0.0)),
            $this->formatAmount((float) ($summary['total_expenses'] ?? 0.0)),
            $this->formatAmount((float) ($summary['net_profit'] ?? 0.0)),
            $this->formatAmount((float) ($summary['total_assets'] ?? 0.0)),
            $this->formatAmount((float) ($summary['total_liabilities'] ?? 0.0)),
        ];

        $rows[] = [
            'SUMMARY',
            'Gross Profit',
            '',
            '',
            '',
            '',
            $this->formatAmount((float) ($summary['gross_profit'] ?? 0.0)),
            '',
            '',
        ];

        foreach ($branches as $branch) {
            if (! is_array($branch)) {
                continue;
            }

            $rows[] = [
                'BRANCH',
                $this->sanitizeCell($branch['branch_name'] ?? ''),
                $this->sanitizeCell($branch['branch_id'] ?? ''),
                $this->formatAmount((float) ($branch['revenue'] ?? 0.0)),
                $this->formatAmount((float) ($branch['cogs'] ?? 0.0)),
                $this->formatAmount((float) ($branch['expenses'] ?? 0.0)),
                $this->formatAmount((float) ($branch['net_profit'] ?? 0.0)),
                $this->formatAmount((float) ($branch['total_assets'] ?? 0.0)),
                $this->formatAmount((float) ($branch['total_liabilities'] ?? 0.0)),
            ];
        }

        foreach ($eliminated as $acc) {
            if (! is_array($acc)) {
                continue;
            }

            $rows[] = [
                'ELIMINATION',
                $this->sanitizeCell($acc['coa_name'] ?? ''),
                $this->sanitizeCell($acc['coa_code'] ?? ''),
                $this->formatAmount((float) ($acc['debit'] ?? 0.0)),
                $this->formatAmount((float) ($acc['credit'] ?? 0.0)),
                '',
                '',
                '',
                '',
            ];
        }

        return $this->encodeRows($rows);
    }

    public function buildFilename(string $slug, ?Branch $branch = null, ?string $suffix = null): string
    {
        return $this->formatter->buildFilename($slug, $branch, $suffix);
    }

    /**
     * @param  list<list<string>>  $rows
     */
    private function encodeRows(array $rows): string
    {
        return $this->formatter->encodeRows($rows);
    }

    private function formatAmount(float $value): string
    {
        return $this->formatter->formatAmount($value);
    }

    private function sanitizeCell(mixed $value): string
    {
        return $this->formatter->sanitizeCell($value);
    }
}
