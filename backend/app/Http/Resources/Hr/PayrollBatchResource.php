<?php

declare(strict_types=1);

namespace App\Http\Resources\Hr;

use App\Models\PayrollBatch;
use App\Models\PayrollBatchItem;
use App\Models\PayoutBatchItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read PayrollBatch $resource
 */
class PayrollBatchResource extends JsonResource
{
    public function __construct(
        PayrollBatch $resource,
        private readonly bool $redactAmounts = false,
        private readonly bool $includeItems = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $b = $this->resource;
        $items = $this->includeItems && ! $this->redactAmounts ? $b->items : collect();
        $payout = ! $this->redactAmounts ? $b->payoutBatch : null;

        return [
            'id' => $b->id,
            'branch_id' => $b->branch_id,
            'branch_name' => $b->branch?->name,
            'branch_code' => $b->branch?->code,
            'run_group_id' => $b->run_group_id,
            'batch_number' => $b->batch_number,
            'period_year_month' => $b->period_year_month,
            'batch_scope' => $b->batch_scope,
            'status' => $b->status,
            'redacted' => $this->redactAmounts,
            'requires_auditor_oversight' => (bool) $b->requires_auditor_oversight,
            'auditor_challenge_expires_at' => $b->auditor_challenge_expires_at?->toIso8601String(),
            'auditor_challenge_consumed_at' => $b->auditor_challenge_consumed_at?->toIso8601String(),
            'auditor_signed_at' => $b->auditor_signed_at?->toIso8601String(),
            'auditor_decision_reason' => $b->auditor_decision_reason,
            'recipient_count' => $b->items_count ?? $b->items->count(),
            'total_gross_amount' => $this->redactAmounts ? null : (float) $b->total_gross_amount,
            'total_pph21_amount' => $this->redactAmounts ? null : (float) $b->total_pph21_amount,
            'total_bpjs_employee' => $this->redactAmounts ? null : (float) $b->total_bpjs_employee,
            'total_bpjs_employer' => $this->redactAmounts ? null : (float) $b->total_bpjs_employer,
            'total_shortage_deduction' => $this->redactAmounts ? null : (float) $b->total_shortage_deduction,
            'total_net_amount' => $this->redactAmounts ? null : (float) $b->total_net_amount,
            'created_by' => $b->created_by,
            'created_by_name' => $b->creator?->full_name,
            'verified_by_name' => $b->verifier?->full_name,
            'verified_at' => $b->verified_at?->toIso8601String(),
            'approved_by_name' => $b->approver?->full_name,
            'approved_at' => $b->approved_at?->toIso8601String(),
            'disbursed_by_name' => $b->disburser?->full_name,
            'disbursed_at' => $b->disbursed_at?->toIso8601String(),
            'approval_item_id' => $b->approval_item_id,
            'notes' => $b->notes,
            'created_at' => $b->created_at?->toIso8601String(),
            'items' => $items->map(static fn (PayrollBatchItem $item): array => [
                'id' => $item->id,
                'employee_id' => $item->employee_id,
                'employee_code' => $item->employee?->employee_code,
                'employee_name' => $item->employee?->full_name,
                'bank_code' => $item->employee?->bank_code,
                'bank_account_number' => $item->employee?->bank_account_number,
                'base_salary' => (float) $item->base_salary,
                'allowances_amount' => (float) $item->allowances_amount,
                'overtime_amount' => (float) $item->overtime_amount,
                'pph21_mode' => $item->pph21_mode,
                'pph21_gross_up_allowance' => (float) $item->pph21_gross_up_allowance,
                'gross_salary' => (float) $item->gross_salary,
                'pph21_employee' => (float) $item->pph21_employee,
                'bpjs_kes_employee' => (float) $item->bpjs_kes_employee,
                'bpjs_jht_employee' => (float) $item->bpjs_jht_employee,
                'bpjs_jp_employee' => (float) $item->bpjs_jp_employee,
                'bpjs_kes_employer' => (float) $item->bpjs_kes_employer,
                'bpjs_jkk_employer' => (float) $item->bpjs_jkk_employer,
                'bpjs_jkm_employer' => (float) $item->bpjs_jkm_employer,
                'bpjs_jht_employer' => (float) $item->bpjs_jht_employer,
                'bpjs_jp_employer' => (float) $item->bpjs_jp_employer,
                'bpjs_employer_total' => (float) $item->bpjs_employer_total,
                'shortage_claim_deduction' => (float) $item->shortage_claim_deduction,
                'shortage_claim_carry_forward' => (float) $item->shortage_claim_carry_forward,
                'net_take_home_pay' => (float) $item->net_take_home_pay,
            ])->values()->all(),
            'payout_batch' => $payout ? [
                'id' => $payout->id,
                'batch_reference' => $payout->batch_reference,
                'status' => $payout->status,
                'total_recipients' => (int) $payout->total_recipients,
                'total_amount' => (float) $payout->total_amount,
                'items' => $payout->items->map(static fn (PayoutBatchItem $pi): array => [
                    'id' => $pi->id,
                    'payroll_batch_item_id' => $pi->payroll_batch_item_id,
                    'recipient_reference_id' => $pi->recipient_reference_id,
                    'bank_code' => $pi->bank_code,
                    'account_number' => $pi->account_number,
                    'account_holder_name' => $pi->account_holder_name,
                    'amount' => (float) $pi->amount,
                    'xendit_disbursement_id' => $pi->xendit_disbursement_id,
                    'status' => $pi->status,
                    'failure_code' => $pi->failure_code,
                    'retry_count' => (int) $pi->retry_count,
                    'disbursed_at' => $pi->disbursed_at?->toIso8601String(),
                ])->values()->all(),
            ] : null,
        ];
    }
}
