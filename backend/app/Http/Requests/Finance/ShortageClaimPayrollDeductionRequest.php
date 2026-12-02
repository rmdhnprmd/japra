<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class ShortageClaimPayrollDeductionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['nullable', 'numeric', 'gt:0', 'max:999999999999'],
            // Fallback only when no HR employees.monthly_base_salary record exists; ignored when HR salary is present.
            'monthly_gross_salary' => ['nullable', 'numeric', 'gt:0', 'max:999999999999'],
            'auto_cap' => ['nullable', 'boolean'],
            'payroll_batch_id' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}

