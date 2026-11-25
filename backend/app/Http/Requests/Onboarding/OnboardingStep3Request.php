<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep3Request extends FormRequest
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
            'code' => ['required', 'string', 'min:2', 'max:32'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'timezone' => ['required', 'string', SharedRules::INDONESIA_TIMEZONES],
            'load_sample_data' => ['sometimes', 'boolean'],
        ];
    }
}

