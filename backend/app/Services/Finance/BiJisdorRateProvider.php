<?php

declare(strict_types=1);

namespace App\Services\Finance;

use DateTimeImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use SimpleXMLElement;
use Throwable;

/**
 * Fetches and parses the official Bank Indonesia JISDOR USD/IDR reference rate feed.
 * Fails loudly when BI upstream is unreachable or returns malformed data.
 */
final class BiJisdorRateProvider
{
    private const DEFAULT_ENDPOINT = 'https://www.bi.go.id/biwebservice/wskursbi.asmx/getSubKursJisdor1';

    /**
     * @return array{ok: true, rate: float, effective_date: string}|array{ok: false, error: string, message: string}
     */
    public function fetchLatestRate(?string $targetDate = null): array
    {
        $endpoint = (string) config('services.bi_jisdor.endpoint', self::DEFAULT_ENDPOINT);
        $timeout = max(2, (int) config('services.bi_jisdor.timeout_seconds', 10));

        $query = [];
        if ($targetDate !== null && trim($targetDate) !== '') {
            $query['tgl'] = trim($targetDate);
        }

        try {
            $response = Http::timeout($timeout)
                ->accept('application/xml, text/xml, */*')
                ->get($endpoint, $query);
        } catch (ConnectionException $e) {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => 'Unable to reach Bank Indonesia JISDOR service: '.$e->getMessage(),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => 'Failed to query Bank Indonesia JISDOR service: '.$e->getMessage(),
            ];
        }

        if (! $response->successful()) {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => sprintf('Bank Indonesia JISDOR service returned HTTP %d.', $response->status()),
            ];
        }

        return $this->parseXmlPayload($response->body(), $targetDate);
    }

    /**
     * @return array{ok: true, rate: float, effective_date: string}|array{ok: false, error: string, message: string}
     */
    public function parseXmlPayload(string $xml, ?string $fallbackDate = null): array
    {
        $trimmed = trim($xml);
        if ($trimmed === '') {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => 'Bank Indonesia JISDOR response body was empty.',
            ];
        }

        $previousUseErrors = libxml_use_internal_errors(true);
        try {
            $root = simplexml_load_string($trimmed);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previousUseErrors);
        }

        if (! $root instanceof SimpleXMLElement) {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => 'Bank Indonesia JISDOR returned invalid XML data.',
            ];
        }

        $tables = $root->xpath('.//*[local-name()="Table"]') ?: [];
        $candidates = [];

        foreach ($tables as $table) {
            $rate = $this->extractRateFromTable($table);
            if ($rate === null || $rate <= 0.0) {
                continue;
            }

            $dateRaw = $this->extractTagText($table, 'tgl_subkursasing')
                ?? $this->extractTagText($table, 'tgl')
                ?? $fallbackDate;

            $effectiveDate = $this->normalizeDate($dateRaw) ?? now('Asia/Jakarta')->toDateString();
            $candidates[] = [
                'rate' => round($rate, 6),
                'effective_date' => $effectiveDate,
            ];
        }

        if ($candidates === []) {
            return [
                'ok' => false,
                'error' => 'JISDOR_UPSTREAM_UNAVAILABLE',
                'message' => 'No valid USD/IDR JISDOR exchange rate found in Bank Indonesia payload.',
            ];
        }

        usort(
            $candidates,
            static fn (array $a, array $b): int => strcmp($b['effective_date'], $a['effective_date']),
        );

        return [
            'ok' => true,
            'rate' => $candidates[0]['rate'],
            'effective_date' => $candidates[0]['effective_date'],
        ];
    }

    private function extractRateFromTable(SimpleXMLElement $table): ?float
    {
        $direct = $this->extractNumeric($table, 'nilai')
            ?? $this->extractNumeric($table, 'kurs_tengah');
        if ($direct !== null && $direct > 0.0) {
            return $direct;
        }

        $buy = $this->extractNumeric($table, 'beli_subkursasing');
        $sell = $this->extractNumeric($table, 'jual_subkursasing');
        if ($buy !== null && $sell !== null && $buy > 0.0 && $sell > 0.0) {
            return ($buy + $sell) / 2.0;
        }

        return $buy ?? $sell;
    }

    private function extractNumeric(SimpleXMLElement $node, string $tagName): ?float
    {
        $raw = $this->extractTagText($node, $tagName);
        if ($raw === null) {
            return null;
        }

        $normalized = str_replace(',', '', $raw);
        if (! is_numeric($normalized)) {
            return null;
        }

        $val = (float) $normalized;

        return $val > 0.0 ? $val : null;
    }

    private function extractTagText(SimpleXMLElement $node, string $tagName): ?string
    {
        $matches = $node->xpath('.//*[local-name()="'.$tagName.'"]');
        if (! is_array($matches) || $matches === []) {
            return null;
        }

        $val = trim((string) $matches[0]);

        return $val !== '' ? $val : null;
    }

    private function normalizeDate(?string $raw): ?string
    {
        if ($raw === null || trim($raw) === '') {
            return null;
        }

        $clean = trim($raw);
        if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $clean, $m) === 1) {
            return $m[1];
        }

        try {
            return (new DateTimeImmutable($clean))->format('Y-m-d');
        } catch (Throwable) {
            return null;
        }
    }
}
