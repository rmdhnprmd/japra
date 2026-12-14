<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;

/**
 * Generates RFC-4180 CSV exports (with UTF-8 BOM and formula-injection protection)
 * for Trial Balance, Profit & Loss, and Balance Sheet financial statements.
 */
final class FinancialReportCsvGenerator
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateTrialBalance(array $report): string
    {
        $rows = is_array($report['rows'] ?? null) ? $report['rows'] : [];
        $totals = is_array($report['totals'] ?? null) ? $report['totals'] : [];
        $debitTotal = (float) ($totals['debit'] ?? 0.0);
        $creditTotal = (float) ($totals['credit'] ?? 0.0);

        $csvRows = [
            ['account_code', 'account_name', 'account_type', 'debit', 'credit', 'net_balance'],
        ];

        foreach ($rows as $row) {
            if (! is_array($row)) {
                continue;
            }
            $debit = (float) ($row['debit'] ?? 0.0);
            $credit = (float) ($row['credit'] ?? 0.0);
            $netBalance = isset($row['net_balance']) ? (float) $row['net_balance'] : ($debit - $credit);

            $csvRows[] = [
                $this->sanitizeCell($row['code'] ?? ''),
                $this->sanitizeCell($row['name'] ?? ''),
                $this->sanitizeCell($row['account_type'] ?? ''),
                $this->formatAmount($debit),
                $this->formatAmount($credit),
                $this->formatAmount($netBalance),
            ];
        }

        $csvRows[] = [
            'TOTAL',
            'Total',
            '',
            $this->formatAmount($debitTotal),
            $this->formatAmount($creditTotal),
            $this->formatAmount($debitTotal - $creditTotal),
        ];

        return $this->encodeRows($csvRows);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateProfitAndLoss(array $report): string
    {
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];

        $csvRows = [
            ['section', 'account_code', 'account_name', 'amount'],
        ];

        $sectionMap = [
            'REVENUE' => is_array($sections['revenue'] ?? null) ? $sections['revenue'] : [],
            'COGS' => is_array($sections['cogs'] ?? null) ? $sections['cogs'] : [],
            'EXPENSE' => is_array($sections['expenses'] ?? null) ? $sections['expenses'] : [],
        ];

        foreach ($sectionMap as $sectionLabel => $items) {
            foreach ($items as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $csvRows[] = [
                    $sectionLabel,
                    $this->sanitizeCell($row['code'] ?? ''),
                    $this->sanitizeCell($row['name'] ?? ''),
                    $this->formatAmount((float) ($row['amount'] ?? 0.0)),
                ];
            }
        }

        $summaryRows = [
            ['Total Revenue', (float) ($summary['total_revenue'] ?? 0.0)],
            ['Total Cost of Goods Sold', (float) ($summary['total_cogs'] ?? 0.0)],
            ['Gross Profit', (float) ($summary['gross_profit'] ?? 0.0)],
            ['Total Operating Expenses', (float) ($summary['total_expenses'] ?? 0.0)],
            ['Net Profit / (Loss)', (float) ($summary['net_profit'] ?? 0.0)],
        ];

        foreach ($summaryRows as [$label, $amount]) {
            $csvRows[] = ['SUMMARY', '', $label, $this->formatAmount($amount)];
        }

        return $this->encodeRows($csvRows);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function generateBalanceSheet(array $report): string
    {
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];

        $csvRows = [
            ['section', 'account_code', 'account_name', 'balance'],
        ];

        $sectionMap = [
            'ASSET' => is_array($sections['assets'] ?? null) ? $sections['assets'] : [],
            'LIABILITY' => is_array($sections['liabilities'] ?? null) ? $sections['liabilities'] : [],
            'EQUITY' => is_array($sections['equity'] ?? null) ? $sections['equity'] : [],
        ];

        foreach ($sectionMap as $sectionLabel => $items) {
            foreach ($items as $row) {
                if (! is_array($row)) {
                    continue;
                }
                $csvRows[] = [
                    $sectionLabel,
                    $this->sanitizeCell($row['code'] ?? ''),
                    $this->sanitizeCell($row['name'] ?? ''),
                    $this->formatAmount((float) ($row['balance'] ?? 0.0)),
                ];
            }
        }

        $summaryRows = [
            ['Total Assets', (float) ($summary['total_assets'] ?? 0.0)],
            ['Total Liabilities', (float) ($summary['total_liabilities'] ?? 0.0)],
            ['Total Equity', (float) ($summary['total_equity'] ?? 0.0)],
            ['Current Period Net Profit / (Loss)', (float) ($summary['current_period_net_profit'] ?? 0.0)],
            ['Total Liabilities & Equity', (float) ($summary['total_liabilities_and_equity'] ?? 0.0)],
        ];

        foreach ($summaryRows as [$label, $amount]) {
            $csvRows[] = ['SUMMARY', '', $label, $this->formatAmount($amount)];
        }

        return $this->encodeRows($csvRows);
    }

    public function buildFilename(
        string $reportSlug,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
        ?string $asOfDate = null,
    ): string {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = 'all-periods';
        if ($asOfDate !== null && trim($asOfDate) !== '') {
            $periodSlug = 'as-of-'.trim($asOfDate);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '' && $dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = trim($dateFrom).'-to-'.trim($dateTo);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '') {
            $periodSlug = 'from-'.trim($dateFrom);
        } elseif ($dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = 'up-to-'.trim($dateTo);
        }

        $raw = strtolower(sprintf('%s-%s-%s', $reportSlug, $scopeSlug, $periodSlug));
        $sanitized = preg_replace('/[^a-z0-9._-]+/', '-', $raw);
        $trimmed = $sanitized !== null ? trim($sanitized, '-') : '';

        return ($trimmed !== '' ? $trimmed : $reportSlug).'.csv';
    }

    /**
     * @param  list<list<string>>  $rows
     */
    private function encodeRows(array $rows): string
    {
        $handle = fopen('php://temp', 'r+');
        if ($handle === false) {
            return self::UTF8_BOM;
        }

        foreach ($rows as $row) {
            fputcsv($handle, $row);
        }

        rewind($handle);
        $content = stream_get_contents($handle);
        fclose($handle);

        return self::UTF8_BOM.($content !== false ? $content : '');
    }

    private function formatAmount(float $value): string
    {
        if (abs($value) < 0.00005) {
            $value = 0.0;
        }

        return number_format($value, 2, '.', '');
    }

    private function sanitizeCell(mixed $value): string
    {
        $cell = (string) ($value ?? '');
        if ($cell !== '' && preg_match('/^[=+\-@\t\r]/', $cell) === 1) {
            return "'".$cell;
        }

        return $cell;
    }
}
