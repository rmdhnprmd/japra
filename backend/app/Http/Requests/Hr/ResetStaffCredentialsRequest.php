<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class ResetStaffCredentialsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'bm_pos_pin' => ['nullable', 'string', SharedRules::POS_PIN_REGEX],
            'online_pin' => ['nullable', 'string', SharedRules::ONLINE_PIN_REGEX],
            'new_password' => ['nullable', 'string', 'min:8', 'max:128'],
            'new_pos_pin' => ['nullable', 'string', SharedRules::POS_PIN_REGEX],
        ];
    }
}
