<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\JournalEntry;
use Illuminate\Support\Facades\DB;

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
            ->with(['branch:id,code,name', 'creator:id,full_name', 'lines.account:id,code,name,account_type'])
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
}
