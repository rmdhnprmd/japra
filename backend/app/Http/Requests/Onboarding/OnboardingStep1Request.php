<?php

declare(strict_types=1);

namespace App\Http\Requests\Onboarding;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class OnboardingStep1Request extends FormRequest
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
            'entity_type' => ['required', 'string', 'in:UMKM,CV,PT'],
            'sod_profile' => ['nullable', 'string', 'in:STRICT,LIGHT'],
            'is_single_approver_mode' => ['sometimes', 'boolean'],
            'legal_name' => ['required', 'string', 'min:2', 'max:200'],
            'display_name' => ['required', 'string', 'min:2', 'max:200'],
            'slug' => ['required', 'string', 'min:3', 'max:80', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'default_timezone' => ['required', 'string', SharedRules::INDONESIA_TIMEZONES],
            'online_pin' => ['required', 'string', SharedRules::ONLINE_PIN_REGEX],
            'auditor_email' => ['nullable', 'email', 'max:255'],
            'npwp' => ['nullable', 'string', 'max:30'],
        ];
    }
}

