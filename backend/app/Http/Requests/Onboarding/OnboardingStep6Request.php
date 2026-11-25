<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep6Request extends FormRequest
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
            'skip' => ['sometimes', 'boolean'],
            'invites' => ['sometimes', 'array', 'max:20'],
            'invites.*.full_name' => ['required_with:invites', 'string', 'min:2', 'max:150'],
            'invites.*.auth_mode' => ['required_with:invites', 'string', 'in:email,staff_id'],
            'invites.*.email' => ['nullable', 'email', 'max:255'],
            'invites.*.staff_id' => ['nullable', 'string', 'max:60'],
            'invites.*.password' => ['nullable', 'string', 'min:8', 'max:128'],
            'invites.*.pos_pin' => ['nullable', 'string', SharedRules::POS_PIN_REGEX],
            'invites.*.roles' => ['required_with:invites', 'array', 'min:1'],
            'invites.*.roles.*' => ['string', 'in:CO_ADMIN,BRANCH_MANAGER,ACCOUNTANT,PURCHASING,WAREHOUSE_STAFF,HR_PAYROLL,SALES_STAFF,PROJECT_STAFF,CASHIER'],
        ];
    }
}

