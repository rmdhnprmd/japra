<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class SyncPosBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'batch_idempotency_key' => ['nullable', 'uuid'],
            'client_time_utc' => ['nullable', 'date'],
            'manual_clock_calibrated' => ['sometimes', 'boolean'],
            'shifts' => ['nullable', 'array', 'max:25'],
            'orders' => ['nullable', 'array', 'max:25'],
            'voids' => ['nullable', 'array', 'max:25'],
        ];
    }
}
