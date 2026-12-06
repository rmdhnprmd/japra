<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\TaxAmendmentRecord;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class TaxAmendmentResource
{
    /**
     * @return array<string, mixed>
     */
    public static function format(TaxAmendmentRecord $r): array
    {
        return [
            'id' => $r->id,
            'branch_id' => $r->branch_id,
            'branch_name' => $r->branch?->name,
            'pos_order_id' => $r->pos_order_id,
            'original_period_ym' => $r->original_period_ym,
            'amended_period_ym' => $r->amended_period_ym,
            'tax_type' => $r->tax_type,
            'dpp_amount' => (float) $r->dpp_amount,
            'tax_amount' => (float) $r->tax_amount,
            'status' => $r->status,
            'bpe_number' => $r->bpe_number,
            'filed_by_name' => $r->filer?->full_name,
            'filed_at' => $r->filed_at?->toIso8601String(),
            'notes' => $r->notes,
            'created_at' => $r->created_at?->toIso8601String(),
        ];
    }

    /**
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatDetail(
        TaxAmendmentRecord $r,
        array $trace,
        array $auditTimeline = [],
    ): array {
        return array_merge(self::format($r), [
            'branch_code' => $r->branch?->code,
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }

    public static function streamCsv(TaxAmendmentRecord $record): StreamedResponse
    {
        return response()->streamDownload(static function () use ($record): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fputcsv($out, ['id', 'branch_code', 'original_period_ym', 'amended_period_ym', 'tax_type', 'dpp_amount', 'tax_amount', 'status', 'bpe_number']);
            fputcsv($out, [
                self::sanitizeCsvCell($record->id),
                self::sanitizeCsvCell($record->branch?->code ?? ''),
                self::sanitizeCsvCell($record->original_period_ym),
                self::sanitizeCsvCell($record->amended_period_ym),
                self::sanitizeCsvCell($record->tax_type),
                self::sanitizeCsvCell($record->dpp_amount),
                self::sanitizeCsvCell($record->tax_amount),
                self::sanitizeCsvCell($record->status),
                self::sanitizeCsvCell($record->bpe_number ?? ''),
            ]);
            fclose($out);
        }, "spt-pembetulan-{$record->original_period_ym}.csv", ['Content-Type' => 'text/csv']);
    }

    private static function sanitizeCsvCell(mixed $value): string
    {
        $cell = (string) ($value ?? '');
        if ($cell !== '' && preg_match('/^[=+\-@\t\r]/', $cell) === 1) {
            return "'".$cell;
        }

        return $cell;
    }
}
