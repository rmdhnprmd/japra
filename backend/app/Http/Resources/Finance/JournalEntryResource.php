<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\JournalEntry;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class JournalEntryResource
{
    /**
     * @return array<string, mixed>
     */
    public static function indexPayload(
        string $tenantId,
        ?Branch $branch,
        ?string $sourceType,
        ?string $dateFrom,
        ?string $dateTo,
    ): array {
        $entries = JournalEntry::query()
            ->with([
                'branch:id,code,name',
                'creator:id,full_name',
                'lines.account:id,code,name,account_type',
                'lines.costCenter:id,code,name,center_type',
                'lines.department:id,code,name',
                'lines.project:id,project_code,name',
            ])
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($sourceType !== null, static fn ($q) => $q->where('source_type', $sourceType))
            ->when($dateFrom !== null, static fn ($q) => $q->where('posting_date', '>=', $dateFrom))
            ->when($dateTo !== null, static fn ($q) => $q->where('posting_date', '<=', $dateTo))
            ->orderByDesc('posting_date')
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        $entryIds = $entries->pluck('id')->all();
        $reversedIds = $entryIds === []
            ? []
            : DB::table('journal_entries')
                ->where('tenant_id', $tenantId)
                ->whereIn('reversal_of_journal_id', $entryIds)
                ->pluck('reversal_of_journal_id')
                ->flip()
                ->all();

        $pendingManual = ApprovalItem::query()
            ->with(['branch:id,code,name', 'maker:id,full_name'])
            ->where('tenant_id', $tenantId)
            ->where('subject_type', 'MANUAL_JOURNAL')
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return [
            'data' => $entries->map(static fn (JournalEntry $je): array => self::formatEntry($je, $reversedIds))->values()->all(),
            'pending_manual_approvals' => $pendingManual->map(static fn (ApprovalItem $item): array => self::formatPendingApproval($item))->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $reversedIds
     * @return array<string, mixed>
     */
    public static function formatEntry(JournalEntry $je, array $reversedIds): array
    {
        return [
            'id' => $je->id,
            'branch_id' => $je->branch_id,
            'branch_name' => $je->branch?->name,
            'journal_number' => $je->journal_number,
            'source_type' => $je->source_type,
            'source_id' => $je->source_id,
            'reversal_of_journal_id' => $je->reversal_of_journal_id,
            'is_reversed' => isset($reversedIds[$je->id]),
            'posting_date' => $je->posting_date?->toDateString(),
            'transaction_date' => $je->transaction_date?->toIso8601String(),
            'status' => $je->status,
            'description' => $je->description,
            'created_by_name' => $je->creator?->full_name,
            'lines' => $je->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'coa_id' => $l->coa_id,
                'coa_code' => $l->account?->code,
                'coa_name' => $l->account?->name,
                'cost_center_id' => $l->cost_center_id,
                'cost_center_code' => $l->costCenter?->code,
                'cost_center_name' => $l->costCenter?->name,
                'department_id' => $l->department_id,
                'department_code' => $l->department?->code,
                'department_name' => $l->department?->name,
                'project_id' => $l->project_id,
                'project_code' => $l->project?->project_code,
                'project_name' => $l->project?->name,
                'debit' => (float) $l->debit,
                'credit' => (float) $l->credit,
                'memo' => $l->memo,
            ])->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $reversedIds
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatDetail(
        JournalEntry $je,
        array $reversedIds,
        array $trace,
        array $auditTimeline = [],
    ): array {
        $reversal = $je->reversalEntry;
        $parent = $je->parentEntry;

        return array_merge(self::formatEntry($je, $reversedIds), [
            'currency_code' => $je->currency_code ?? 'IDR',
            'exchange_rate' => (float) ($je->exchange_rate ?? 1.0),
            'total_debit' => round((float) $je->lines->sum('debit'), 4),
            'total_credit' => round((float) $je->lines->sum('credit'), 4),
            'lines' => $je->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'coa_id' => $l->coa_id,
                'coa_code' => $l->account?->code,
                'coa_name' => $l->account?->name,
                'account_type' => $l->account?->account_type,
                'cost_center_id' => $l->cost_center_id,
                'cost_center_code' => $l->costCenter?->code,
                'cost_center_name' => $l->costCenter?->name,
                'department_id' => $l->department_id,
                'department_code' => $l->department?->code,
                'department_name' => $l->department?->name,
                'project_id' => $l->project_id,
                'project_code' => $l->project?->project_code,
                'project_name' => $l->project?->name,
                'debit' => (float) $l->debit,
                'credit' => (float) $l->credit,
                'memo' => $l->memo,
            ])->values()->all(),
            'reversal_entry' => $reversal instanceof JournalEntry ? [
                'id' => $reversal->id,
                'journal_number' => $reversal->journal_number,
                'posting_date' => $reversal->posting_date?->toDateString(),
                'created_at' => $reversal->created_at?->toIso8601String(),
            ] : null,
            'parent_entry' => $parent instanceof JournalEntry ? [
                'id' => $parent->id,
                'journal_number' => $parent->journal_number,
                'posting_date' => $parent->posting_date?->toDateString(),
                'created_at' => $parent->created_at?->toIso8601String(),
            ] : null,
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatPendingApproval(ApprovalItem $item): array
    {
        return [
            'id' => $item->id,
            'branch_name' => $item->branch?->name,
            'subject_reference' => $item->subject_reference,
            'subject_summary' => $item->subject_summary,
            'amount' => (float) $item->amount,
            'status' => $item->status,
            'tier_level' => (int) $item->tier_level,
            'maker_name' => $item->maker?->full_name,
        ];
    }

    public static function streamCsv(
        string $tenantId,
        ?Branch $branch,
        ?string $sourceType,
        ?string $dateFrom,
        ?string $dateTo,
    ): StreamedResponse {
        $filename = self::buildCsvFilename($branch, $dateFrom, $dateTo);

        return response()->streamDownload(static function () use ($tenantId, $branch, $sourceType, $dateFrom, $dateTo): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'journal_number',
                'posting_date',
                'branch_code',
                'branch_name',
                'source_type',
                'status',
                'is_reversed',
                'description',
                'coa_code',
                'coa_name',
                'account_type',
                'debit',
                'credit',
                'line_memo',
                'created_by',
            ]);

            $conn = DB::connection('pgsql_read');
            $chunkSize = 200;
            $page = 1;

            while (true) {
                // Short read-only transaction per chunk so PostgreSQL FORCE RLS keeps app.current_tenant_id
                ['entries' => $entries, 'reversedIds' => $reversedIds] = $conn->transaction(
                    static function () use ($conn, $tenantId, $branch, $sourceType, $dateFrom, $dateTo, $page, $chunkSize): array {
                        $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
                        $conn->statement('SET LOCAL TRANSACTION READ ONLY');

                        $entries = JournalEntry::on('pgsql_read')
                            ->with(['branch:id,code,name', 'creator:id,full_name', 'lines.account:id,code,name,account_type'])
                            ->where('tenant_id', $tenantId)
                            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
                            ->when($sourceType !== null && $sourceType !== '', static fn ($q) => $q->where('source_type', $sourceType))
                            ->when($dateFrom !== null && $dateFrom !== '', static fn ($q) => $q->where('posting_date', '>=', $dateFrom))
                            ->when($dateTo !== null && $dateTo !== '', static fn ($q) => $q->where('posting_date', '<=', $dateTo))
                            ->orderByDesc('posting_date')
                            ->orderByDesc('created_at')
                            ->orderByDesc('id')
                            ->forPage($page, $chunkSize)
                            ->get();

                        $entryIds = $entries->pluck('id')->all();
                        $reversedIds = $entryIds === []
                            ? []
                            : $conn->table('journal_entries')
                                ->where('tenant_id', $tenantId)
                                ->whereIn('reversal_of_journal_id', $entryIds)
                                ->pluck('reversal_of_journal_id')
                                ->flip()
                                ->all();

                        return [
                            'entries' => $entries,
                            'reversedIds' => $reversedIds,
                        ];
                    }
                );

                if ($entries->isEmpty()) {
                    break;
                }

                foreach ($entries as $entry) {
                    $isReversed = isset($reversedIds[$entry->id]) ? 'YES' : 'NO';
                    $postingDate = $entry->posting_date?->toDateString() ?? '';
                    $branchCode = $entry->branch?->code ?? '';
                    $branchName = $entry->branch?->name ?? '';
                    $creatorName = $entry->creator?->full_name ?? '';

                    foreach ($entry->lines as $line) {
                        fputcsv($out, [
                            self::sanitizeCsvCell($entry->journal_number),
                            self::sanitizeCsvCell($postingDate),
                            self::sanitizeCsvCell($branchCode),
                            self::sanitizeCsvCell($branchName),
                            self::sanitizeCsvCell($entry->source_type),
                            self::sanitizeCsvCell($entry->status),
                            $isReversed,
                            self::sanitizeCsvCell($entry->description),
                            self::sanitizeCsvCell($line->account?->code ?? ''),
                            self::sanitizeCsvCell($line->account?->name ?? ''),
                            self::sanitizeCsvCell($line->account?->account_type ?? ''),
                            number_format((float) $line->debit, 2, '.', ''),
                            number_format((float) $line->credit, 2, '.', ''),
                            self::sanitizeCsvCell($line->memo ?? ''),
                            self::sanitizeCsvCell($creatorName),
                        ]);
                    }
                }

                if ($entries->count() < $chunkSize) {
                    break;
                }

                $page++;
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    private static function buildCsvFilename(?Branch $branch, ?string $dateFrom, ?string $dateTo): string
    {
        $scopeSlug = $branch !== null
            ? (trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : trim((string) $branch->name))
            : 'all-branches';

        $periodSlug = 'all-periods';
        if ($dateFrom !== null && trim($dateFrom) !== '' && $dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = trim($dateFrom).'-to-'.trim($dateTo);
        } elseif ($dateFrom !== null && trim($dateFrom) !== '') {
            $periodSlug = 'from-'.trim($dateFrom);
        } elseif ($dateTo !== null && trim($dateTo) !== '') {
            $periodSlug = 'up-to-'.trim($dateTo);
        }

        $raw = strtolower(sprintf('journals-%s-%s', $scopeSlug, $periodSlug));
        $sanitized = preg_replace('/[^a-z0-9._-]+/', '-', $raw);
        $trimmed = $sanitized !== null ? trim($sanitized, '-') : '';

        return ($trimmed !== '' ? $trimmed : 'journals').'.csv';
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
