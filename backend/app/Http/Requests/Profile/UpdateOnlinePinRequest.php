<?php

declare(strict_types=1);

namespace App\Http\Requests\Profile;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class UpdateOnlinePinRequest extends FormRequest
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
            'mode' => ['required', 'string', 'in:change,reset'],
            'current_pin' => ['nullable', 'string', SharedRules::ONLINE_PIN_REGEX],
            'current_password' => ['nullable', 'string'],
            'new_online_pin' => ['required', 'string', SharedRules::ONLINE_PIN_REGEX],
        ];
    }
}

