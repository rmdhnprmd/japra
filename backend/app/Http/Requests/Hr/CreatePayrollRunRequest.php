<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class CreatePayrollRunRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'include_owner' => ['nullable', 'boolean'],
            'default_pph21_mode' => ['nullable', 'string', 'in:NET,GROSS_UP'],
            'auto_calculate_bpjs' => ['nullable', 'boolean'],
            'auto_deduct_shortage_claims' => ['nullable', 'boolean'],
            'auto_cap_shortage' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'entries' => ['nullable', 'array'],
            'entries.*.employee_id' => ['required_with:entries', 'uuid'],
            'entries.*.base_salary' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.allowances_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.overtime_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.pph21_mode' => ['nullable', 'string', 'in:NET,GROSS_UP'],
            'entries.*.pph21_employee' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.pph21_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.auto_calculate_bpjs' => ['nullable', 'boolean'],
            'entries.*.bpjs_kes_employee' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jht_employee' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jp_employee' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_kes_employer' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jkk_employer' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jkm_employer' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jht_employer' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.bpjs_jp_employer' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'entries.*.auto_deduct_shortage_claims' => ['nullable', 'boolean'],
            'entries.*.auto_cap_shortage' => ['nullable', 'boolean'],
            'entries.*.shortage_claim_deduction' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
        ];
    }
}
