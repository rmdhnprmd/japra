<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class OpenPosShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'client_generated_uuid' => ['nullable', 'uuid'],
            'opening_cash_float' => ['required', 'numeric', 'min:0', 'max:1000000000'],
            'is_cover_shift' => ['sometimes', 'boolean'],
            'cover_shift_reason' => ['nullable', 'string', 'max:500'],
            'opened_at' => ['nullable', 'date'],
        ];
    }
}
