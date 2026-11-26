<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class PosCashMovementRequest extends FormRequest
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
            'event_type' => ['required', 'string', 'in:CASH_IN,CASH_OUT'],
            'amount' => ['required', 'numeric', 'gt:0', 'max:1000000000'],
            'notes' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }
}
