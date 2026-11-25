<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use App\Services\Onboarding\OnboardingCatalogService;
use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep5Request extends FormRequest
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
            'preset' => ['required', 'string', 'in:CONSERVATIVE,MODERATE,FLEXIBLE,CONFIGURE_LATER'],
            'branch_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'ta_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:5'],
            'overrides' => ['sometimes', 'array'],
            'overrides.*.transaction_type' => [
                'required_with:overrides',
                'string',
                'in:'.implode(',', OnboardingCatalogService::APPROVAL_TRANSACTION_TYPES),
            ],
            'overrides.*.manager_limit' => ['required_with:overrides', 'numeric', 'min:500000', 'max:1000000000'],
        ];
    }
}

