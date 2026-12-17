<?php

declare(strict_types=1);

namespace App\Http\Requests\Profile;

use Illuminate\Foundation\Http\FormRequest;

class ResetMfaRequest extends FormRequest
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
            'current_password' => ['nullable', 'string', 'max:128'],
            'online_pin' => ['nullable', 'string', 'regex:/^\d{6,8}$/'],
        ];
    }
}
