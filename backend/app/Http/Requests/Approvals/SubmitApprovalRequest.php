<?php

declare(strict_types=1);

namespace App\Http\Requests\Approvals;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class SubmitApprovalRequest extends FormRequest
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
            'subject_type' => ['required', 'string', 'max:50'],
            'subject_id' => ['nullable', 'uuid'],
            'subject_reference' => ['nullable', 'string', 'max:120'],
            'subject_summary' => ['required', 'string', 'max:500'],
            'amount' => SharedRules::monetaryAmount(),
            'has_anomaly_flag' => ['sometimes', 'boolean'],
            'is_payroll_final' => ['sometimes', 'boolean'],
            'payroll_sub_batch' => ['nullable', 'in:REGULAR,EXECUTIVE,OWNER'],
            'is_period_reopen' => ['sometimes', 'boolean'],
        ];
    }
}

