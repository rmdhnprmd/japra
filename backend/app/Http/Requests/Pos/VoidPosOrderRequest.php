<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class VoidPosOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'manager_pin' => ['required', 'string', 'digits:6'],
            'authorizer_user_id' => ['nullable', 'uuid'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
            'client_generated_uuid' => ['nullable', 'uuid'],
            'is_offline_void' => ['sometimes', 'boolean'],
        ];
    }
}
