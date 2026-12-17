<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Models\Branch;

/**
 * Generates RFC-4180 CSV exports (UTF-8 BOM + formula-injection protection)
 * for General Ledger Detail (Account Ledger / Buku Besar).
 */
final class AccountLedgerCsvGenerator
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * @param  array<string, mixed>  $report
     */
    public function generate(array $report): string
    {
        $account = is_array($report['account'] ?? null) ? $report['account'] : [];
        $summary = is_array($report['summary'] ?? null) ? $report['summary'] : [];
        $entries = is_array($report['entries'] ?? null) ? $report['entries'] : [];

        $openingBalance = (float) ($summary['opening_balance'] ?? 0.0);
        $periodDebit = (float) ($summary['period_debit'] ?? 0.0);
        $periodCredit = (float) ($summary['period_credit'] ?? 0.0);
        $closingBalance = (float) ($summary['closing_balance'] ?? 0.0);
        $accountLabel = trim(sprintf('%s - %s', (string) ($account['code'] ?? ''), (string) ($account['name'] ?? '')));

        $csvRows = [
            [
                'posting_date',
                'journal_number',
                'branch_code',
                'branch_name',
                'source_type',
                'description',
                'memo',
                'debit',
                'credit',
                'running_balance',
                'cost_center_code',
                'department_code',
                'project_code',
            ],
            [
                '',
                'OPENING_BALANCE',
                '',
                '',
                'OPENING',
                $this->sanitizeCell('Opening Balance · '.$accountLabel),
                '',
                '0.00',
                '0.00',
                $this->formatAmount($openingBalance),
                '',
                '',
                '',
            ],
        ];

        foreach ($entries as $entry) {
            if (! is_array($entry)) {
                continue;
            }
            $csvRows[] = [
                $this->sanitizeCell($entry['posting_date'] ?? ''),
                $this->sanitizeCell($entry['journal_number'] ?? ''),
                $this->sanitizeCell($entry['branch_code'] ?? ''),
                $this->sanitizeCell($entry['branch_name'] ?? ''),
                $this->sanitizeCell($entry['source_type'] ?? ''),
                $this->sanitizeCell($entry['description'] ?? ''),
                $this->sanitizeCell($entry['memo'] ?? ''),
                $this->formatAmount((float) ($entry['debit'] ?? 0.0)),
                $this->formatAmount((float) ($entry['credit'] ?? 0.0)),
                $this->formatAmount((float) ($entry['running_balance'] ?? 0.0)),
                $this->sanitizeCell($entry['cost_center_code'] ?? ''),
                $this->sanitizeCell($entry['department_code'] ?? ''),
                $this->sanitizeCell($entry['project_code'] ?? ''),
            ];
        }

        $csvRows[] = [
            '',
            'CLOSING_BALANCE',
            '',
            '',
            'SUMMARY',
            $this->sanitizeCell('Closing Balance · '.$accountLabel),
            '',
            $this->formatAmount($periodDebit),
            $this->formatAmount($periodCredit),
            $this->formatAmount($closingBalance),
            '',
            '',
            '',
        ];

        return $this->encodeRows($csvRows);
    }

    public function buildFilename(
        string $coaCode,
        ?Branch $branch,
        ?string $dateFrom = null,
        ?string $dateTo = null,
    ): string {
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

        $raw = strtolower(sprintf('account-ledger-%s-%s-%s', trim($coaCode), $scopeSlug, $periodSlug));
        $sanitized = preg_replace('/[^a-z0-9._-]+/', '-', $raw);
        $trimmed = $sanitized !== null ? trim($sanitized, '-') : '';

        return ($trimmed !== '' ? $trimmed : 'account-ledger').'.csv';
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
