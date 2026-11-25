<?php

declare(strict_types=1);

namespace App\Http\Requests\Profile;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class UpdatePosPinRequest extends FormRequest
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
            'current_password' => ['required', 'string'],
            'new_pos_pin' => ['required', 'string', SharedRules::POS_PIN_REGEX],
        ];
    }
}

