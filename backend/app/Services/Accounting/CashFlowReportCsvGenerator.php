<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;

/**
 * Generates RFC-4180 CSV exports (with UTF-8 BOM and formula-injection protection)
 * for Direct Cash Flow Statements.
 */
final class CashFlowReportCsvGenerator
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * @param  array<string, mixed>  $report
     */
    public function generate(array $report): string
    {
        $sections = is_array($report['sections'] ?? null) ? $report['sections'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];

        $csvRows = [
            ['section', 'account_code', 'account_name', 'amount'],
        ];

        $sectionMap = [
            'OPERATING' => is_array($sections['operating'] ?? null) ? $sections['operating'] : [],
            'INVESTING' => is_array($sections['investing'] ?? null) ? $sections['investing'] : [],
            'FINANCING' => is_array($sections['financing'] ?? null) ? $sections['financing'] : [],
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
            ['Opening Cash & Equivalents', (float) ($summary['opening_cash'] ?? 0.0)],
            ['Net Cash from Operating Activities', (float) ($summary['operating_net'] ?? 0.0)],
            ['Net Cash from Investing Activities', (float) ($summary['investing_net'] ?? 0.0)],
            ['Net Cash from Financing Activities', (float) ($summary['financing_net'] ?? 0.0)],
            ['Net Increase / (Decrease) in Cash', (float) ($summary['net_cash_change'] ?? 0.0)],
            ['Closing Cash & Equivalents', (float) ($summary['closing_cash'] ?? 0.0)],
        ];

        foreach ($summaryRows as [$label, $amount]) {
            $csvRows[] = ['SUMMARY', '', $label, $this->formatAmount($amount)];
        }

        return $this->encodeRows($csvRows);
    }

    public function buildFilename(?Branch $branch, ?string $dateFrom = null, ?string $dateTo = null): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = 'all-periods';
        if ($dateFrom !== null && trim($dateFrom) !== '' && $dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = trim($dateFrom).'-to-'.trim($dateTo);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '') {
            $periodSlug = 'from-'.trim($dateFrom);
        } elseif ($dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = 'up-to-'.trim($dateTo);
        }

        $raw = strtolower(sprintf('cash-flow-%s-%s', $scopeSlug, $periodSlug));
        $sanitized = preg_replace('/[^a-z0-9._-]+/', '-', $raw);
        $trimmed = $sanitized !== null ? trim($sanitized, '-') : '';

        return ($trimmed !== '' ? $trimmed : 'cash-flow').'.csv';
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
