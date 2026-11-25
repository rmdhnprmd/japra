<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep2Request extends FormRequest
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
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'unit_type' => ['required', 'string', SharedRules::BUSINESS_UNIT_TYPES],
        ];
    }
}

