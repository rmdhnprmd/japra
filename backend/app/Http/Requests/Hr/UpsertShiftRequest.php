<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class UpsertShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'shifts' => ['required', 'array', 'min:1', 'max:200'],
            'shifts.*.employee_id' => ['required', 'uuid'],
            'shifts.*.shift_date' => ['required', 'date'],
            'shifts.*.shift_name' => ['required', 'string', 'min:2', 'max:60'],
            'shifts.*.start_time' => ['required', 'date_format:H:i'],
            'shifts.*.end_time' => ['required', 'date_format:H:i'],
            'shifts.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
