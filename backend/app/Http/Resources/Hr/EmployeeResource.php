<?php

declare(strict_types=1);

namespace App\Http\Resources\Hr;

use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Employee $resource
 */
class EmployeeResource extends JsonResource
{
    public function __construct(
        Employee $resource,
        private readonly bool $salaryVisible,
        private readonly string $batchScope,
        private readonly bool $canResetCredentials,
        private readonly float $openShortageClaimBalance,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $emp = $this->resource;

        return [
            'id' => $emp->id,
            'branch_id' => $emp->branch_id,
            'branch_name' => $emp->branch?->name,
            'branch_code' => $emp->branch?->code,
            'user_id' => $emp->user_id,
            'staff_id' => $emp->user?->staff_id,
            'employee_code' => $emp->employee_code,
            'full_name' => $emp->full_name,
            'contact_email' => $emp->contact_email,
            'phone_number' => $emp->phone_number,
            'employment_type' => $emp->employment_type,
            'position_title' => $emp->position_title,
            'department' => $emp->department,
            'ptkp_status' => $emp->ptkp_status,
            'bank_code' => $this->salaryVisible ? $emp->bank_code : null,
            'bank_account_number' => $this->salaryVisible ? $emp->bank_account_number : null,
            'bank_account_holder' => $this->salaryVisible ? $emp->bank_account_holder : null,
            'monthly_base_salary' => $this->salaryVisible ? (float) $emp->monthly_base_salary : null,
            'fixed_allowance_amount' => $this->salaryVisible ? (float) $emp->fixed_allowance_amount : null,
            'bpjs_kes_number' => $emp->bpjs_kes_number,
            'bpjs_tk_number' => $emp->bpjs_tk_number,
            'salary_visible' => $this->salaryVisible,
            'salary_redacted' => ! $this->salaryVisible,
            'is_executive' => (bool) $emp->is_executive,
            'batch_scope' => $this->batchScope,
            'nik_masked' => $emp->nik_masked,
            'npwp_masked' => $emp->npwp_masked,
            'has_tax_vault_record' => $emp->tax_id_vault_ref !== null,
            'joined_at' => $emp->joined_at?->toDateString(),
            'resigned_at' => $emp->resigned_at?->toDateString(),
            'birth_date' => $this->salaryVisible ? $emp->birth_date?->toDateString() : null,
            'annual_leave_quota' => (int) $emp->annual_leave_quota,
            'annual_leave_used' => (int) $emp->annual_leave_used,
            'annual_leave_remaining' => max(0, (int) $emp->annual_leave_quota - (int) $emp->annual_leave_used),
            'open_shortage_claim_balance' => round($this->openShortageClaimBalance, 4),
            'can_reset_credentials' => $this->canResetCredentials,
            'status' => $emp->status,
            'created_at' => $emp->created_at?->toIso8601String(),
        ];
    }
}
