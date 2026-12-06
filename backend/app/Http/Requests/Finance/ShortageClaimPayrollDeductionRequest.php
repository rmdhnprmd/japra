<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ShortageClaimPayrollDeductionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $tenantId = $this->user()?->tenant_id;

        return [
            'amount' => ['nullable', 'numeric', 'gt:0', 'max:999999999999'],
            // Fallback only when no HR employees.monthly_base_salary record exists; ignored when HR salary is present.
            'monthly_gross_salary' => ['nullable', 'numeric', 'gt:0', 'max:999999999999'],
            'auto_cap' => ['nullable', 'boolean'],
            'payroll_batch_id' => ['nullable', 'uuid', Rule::exists('payroll_batches', 'id')->where('tenant_id', $tenantId)],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
