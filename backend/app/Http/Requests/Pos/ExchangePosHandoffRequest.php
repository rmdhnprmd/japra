<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ExchangePosHandoffRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'handoff_code' => ['required', 'string', 'max:120'],
            'device_id' => ['nullable', 'uuid'],
            'sandbox_preview' => ['sometimes', 'boolean'],
        ];
    }
}
