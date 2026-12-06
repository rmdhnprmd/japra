<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\ApprovalItem;
use App\Models\EmployeeShortageClaim;

final class ShortageClaimResource
{
    /**
     * @return array<string, mixed>
     */
    public static function format(EmployeeShortageClaim $c): array
    {
        return [
            'id' => $c->id,
            'branch_id' => $c->branch_id,
            'branch_name' => $c->branch?->name,
            'employee_user_id' => $c->employee_user_id,
            'employee_name' => $c->employeeUser?->full_name,
            'source_type' => $c->source_type,
            'source_reference_id' => $c->source_reference_id,
            'total_claim_amount' => (float) $c->total_claim_amount,
            'deducted_amount' => (float) $c->deducted_amount,
            'remaining_balance' => (float) $c->remaining_balance,
            'status' => $c->status,
            'settlement_method' => $c->settlement_method,
            'receipt_attachment_key' => $c->receipt_attachment_key,
            'resolved_by_name' => $c->resolver?->full_name,
            'resolved_at' => $c->resolved_at?->toIso8601String(),
            'resolution_notes' => $c->resolution_notes,
        ];
    }

    /**
     * @param  array<string, mixed>  $trace
     * @param  list<array<string, mixed>>  $auditTimeline
     * @return array<string, mixed>
     */
    public static function formatDetail(
        EmployeeShortageClaim $c,
        ?ApprovalItem $writeOffApproval,
        array $trace,
        array $auditTimeline = [],
    ): array {
        return array_merge(self::format($c), [
            'created_at' => $c->created_at?->toIso8601String(),
            'updated_at' => $c->updated_at?->toIso8601String(),
            'cash_bank_account_id' => $c->cash_bank_account_id,
            'cash_bank_account_name' => $c->cashBankAccount?->name,
            'settlement_journal_entry_id' => $c->settlement_journal_entry_id,
            'settlement_journal_number' => $c->settlementJournalEntry?->journal_number,
            'last_payroll_batch_id' => $c->last_payroll_batch_id,
            'active_write_off_approval_id' => $writeOffApproval?->id,
            'trace' => $trace,
            'audit_timeline' => $auditTimeline,
        ]);
    }
}
