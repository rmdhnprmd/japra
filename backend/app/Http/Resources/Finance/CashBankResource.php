<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\ApprovalItem;
use App\Models\BankReconciliation;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\JournalEntry;

final class CashBankResource
{
    /**
     * @return array<string, mixed>
     */
    public static function indexPayload(string $tenantId, ?Branch $branch): array
    {
        $accounts = CashBankAccount::query()
            ->with(['branch:id,code,name', 'account:id,code,name'])
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderBy('name')
            ->get();

        $reconciliations = BankReconciliation::query()
            ->with(['branch:id,code,name', 'cashBankAccount:id,name,account_type', 'lines'])
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return [
            'accounts' => $accounts->map(static fn (CashBankAccount $a): array => self::formatAccount($a))->values()->all(),
            'reconciliations' => $reconciliations->map(static fn (BankReconciliation $r): array => self::formatReconciliation($r))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatAccount(CashBankAccount $a): array
    {
        return [
            'id' => $a->id,
            'branch_id' => $a->branch_id,
            'branch_name' => $a->branch?->name,
            'coa_id' => $a->coa_id,
            'coa_code' => $a->account?->code,
            'coa_name' => $a->account?->name,
            'name' => $a->name,
            'account_type' => $a->account_type,
            'bank_name' => $a->bank_name,
            'account_number' => $a->account_number,
            'currency_code' => $a->currency_code ?? 'IDR',
            'balance' => (float) $a->balance,
            'is_active' => (bool) $a->is_active,
            'last_reconciled_at' => $a->last_reconciled_at?->toIso8601String(),
            'last_reconciled_balance' => $a->last_reconciled_balance !== null ? (float) $a->last_reconciled_balance : null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatReconciliation(BankReconciliation $r): array
    {
        return [
            'id' => $r->id,
            'branch_id' => $r->branch_id,
            'branch_name' => $r->branch?->name,
            'cash_bank_account_id' => $r->cash_bank_account_id,
            'account_name' => $r->cashBankAccount?->name,
            'reconciliation_number' => $r->reconciliation_number,
            'statement_date' => $r->statement_date?->toDateString(),
            'statement_ending_balance' => (float) $r->statement_ending_balance,
            'book_balance_snapshot' => (float) $r->book_balance_snapshot,
            'difference_amount' => (float) $r->difference_amount,
            'status' => $r->status,
            'notes' => $r->notes,
            'reconciled_at' => $r->reconciled_at?->toIso8601String(),
            'lines' => $r->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'line_date' => $l->line_date?->toDateString(),
                'reference_no' => $l->reference_no,
                'description' => $l->description,
                'amount' => (float) $l->amount,
                'direction' => $l->direction,
                'is_matched' => (bool) $l->is_matched,
                'matched_journal_entry_id' => $l->matched_journal_entry_id,
            ])->values()->all(),
        ];
    }

    /**
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatReconciliationDetail(
        BankReconciliation $r,
        ?ApprovalItem $approval,
        ?JournalEntry $adjustmentJournal,
        array $trace,
        array $auditTimeline = [],
    ): array {
        return array_merge(self::formatReconciliation($r), [
            'account_type' => $r->cashBankAccount?->account_type,
            'bank_name' => $r->cashBankAccount?->bank_name,
            'account_number' => $r->cashBankAccount?->account_number,
            'coa_code' => $r->cashBankAccount?->account?->code,
            'coa_name' => $r->cashBankAccount?->account?->name,
            'reconciled_by_name' => $r->reconciler?->full_name,
            'approved_by_name' => $r->approver?->full_name,
            'matched_count' => $r->lines->where('is_matched', true)->count(),
            'unmatched_count' => $r->lines->where('is_matched', false)->count(),
            'approval_item_id' => $approval?->id,
            'adjustment_journal' => $adjustmentJournal instanceof JournalEntry ? [
                'id' => $adjustmentJournal->id,
                'journal_number' => $adjustmentJournal->journal_number,
            ] : null,
            'lines' => $r->lines->map(static fn ($l): array => [
                'id' => $l->id,
                'line_date' => $l->line_date?->toDateString(),
                'reference_no' => $l->reference_no,
                'description' => $l->description,
                'amount' => (float) $l->amount,
                'direction' => $l->direction,
                'is_matched' => (bool) $l->is_matched,
                'matched_journal_entry_id' => $l->matched_journal_entry_id,
                'matched_journal_number' => $l->matchedJournalEntry?->journal_number,
            ])->values()->all(),
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }
}
