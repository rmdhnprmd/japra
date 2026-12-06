<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class DecideProjectTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'decision' => ['required', 'string', 'in:APPROVE,REQUEST_REVISION,REQUEST_CHANGES,REJECT'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'version' => ['nullable', 'integer', 'min:1'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
