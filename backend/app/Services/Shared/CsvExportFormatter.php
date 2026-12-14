<?php

declare(strict_types=1);

namespace App\Services\Shared;

use App\Models\Branch;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Shared RFC-4180 CSV encoder with UTF-8 BOM, spreadsheet formula-injection sanitization,
 * normalized numeric formatting, and consistent download response construction.
 */
final class CsvExportFormatter
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    /**
     * @param  list<list<string>>  $rows
     */
    public function encodeRows(array $rows): string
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

    public function formatAmount(float $value): string
    {
        if (abs($value) < 0.00005) {
            $value = 0.0;
        }

        return number_format($value, 2, '.', '');
    }

    public function sanitizeCell(mixed $value): string
    {
        $cell = (string) ($value ?? '');
        if ($cell !== '' && preg_match('/^[=+\-@\t\r]/', $cell) === 1) {
            return "'".$cell;
        }

        return $cell;
    }

    public function buildFilename(string $slug, ?Branch $branch = null, ?string $suffix = null): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'all-branches';

        $parts = [$slug, $scopeSlug];
        if ($suffix !== null && trim($suffix) !== '') {
            $parts[] = trim($suffix);
        }

        $raw = strtolower(implode('-', $parts));
        $sanitized = preg_replace('/[^a-z0-9._-]+/', '-', $raw);
        $trimmed = $sanitized !== null ? trim($sanitized, '-') : '';

        return ($trimmed !== '' ? $trimmed : $slug).'.csv';
    }

    public function csvResponse(string $csv, string $filename): HttpResponse
    {
        return response($csv, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
