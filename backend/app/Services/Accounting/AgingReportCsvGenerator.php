<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;

/**
 * Generates RFC-4180 CSV exports (UTF-8 BOM + formula-injection protection)
 * for AR Aging and AP Aging schedules.
 */
final class AgingReportCsvGenerator
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * @param  array<string, mixed>  $report
     */
    public function generate(array $report): string
    {
        $rows = is_array($report['rows'] ?? null) ? $report['rows'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $isAr = ($report['report_type'] ?? 'AR_AGING') === 'AR_AGING';

        $csvRows = [
            [
                $isAr ? 'customer_name' : 'supplier_name',
                'document_count',
                'current',
                'days_1_30',
                'days_31_60',
                'days_61_90',
                'days_over_90',
                'total_outstanding',
            ],
        ];

        foreach ($rows as $row) {
            if (! is_array($row)) {
                continue;
            }
            $csvRows[] = [
                $this->sanitizeCell($row['counterparty_name'] ?? ''),
                (string) ((int) ($row['document_count'] ?? 0)),
                $this->formatAmount((float) ($row['current'] ?? 0.0)),
                $this->formatAmount((float) ($row['days_1_30'] ?? 0.0)),
                $this->formatAmount((float) ($row['days_31_60'] ?? 0.0)),
                $this->formatAmount((float) ($row['days_61_90'] ?? 0.0)),
                $this->formatAmount((float) ($row['days_over_90'] ?? 0.0)),
                $this->formatAmount((float) ($row['total_outstanding'] ?? 0.0)),
            ];
        }

        $csvRows[] = [
            'TOTAL',
            (string) ((int) ($summary['document_count'] ?? 0)),
            $this->formatAmount((float) ($summary['current'] ?? 0.0)),
            $this->formatAmount((float) ($summary['days_1_30'] ?? 0.0)),
            $this->formatAmount((float) ($summary['days_31_60'] ?? 0.0)),
            $this->formatAmount((float) ($summary['days_61_90'] ?? 0.0)),
            $this->formatAmount((float) ($summary['days_over_90'] ?? 0.0)),
            $this->formatAmount((float) ($summary['total_outstanding'] ?? 0.0)),
        ];

        return $this->encodeRows($csvRows);
    }

    public function buildFilename(string $reportSlug, ?Branch $branch, ?string $asOfDate = null): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'consolidated';

        $periodSlug = ($asOfDate !== null && trim($asOfDate) !== '')
            ? 'as-of-'.trim($asOfDate)
            : 'as-of-current';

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
