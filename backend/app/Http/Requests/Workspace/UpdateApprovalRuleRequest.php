<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class UpdateApprovalRuleRequest extends FormRequest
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
            'manager_limit' => SharedRules::monetaryAmount(),
            'hard_cap' => SharedRules::monetaryAmount(),
            'branch_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:14'],
            'ta_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:14'],
            'online_pin' => ['nullable', 'string'],
        ];
    }
}

