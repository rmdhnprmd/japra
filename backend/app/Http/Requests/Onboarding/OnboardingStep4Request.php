<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep4Request extends FormRequest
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
            'enabled_addons' => ['sometimes', 'array'],
            'enabled_addons.*' => ['string', 'max:60'],
            'active_roles' => ['sometimes', 'array'],
            'active_roles.*' => ['string', 'max:60'],
        ];
    }
}

