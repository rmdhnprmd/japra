<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'period_start' => ['sometimes', 'date_format:Y-m-d'],
            'period_end' => ['sometimes', 'date_format:Y-m-d'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'entries' => ['sometimes', 'array', 'min:1'],
            'entries.*.milestone_id' => ['nullable', 'uuid'],
            'entries.*.work_date' => ['required_with:entries', 'date_format:Y-m-d'],
            'entries.*.task_title' => ['required_with:entries', 'string', 'min:2', 'max:180'],
            'entries.*.activity_notes' => ['required_with:entries', 'string', 'min:2', 'max:1000'],
            'entries.*.hours' => ['required_with:entries', 'numeric', 'gt:0', 'max:24'],
            'entries.*.is_billable' => ['required_with:entries', 'boolean'],
            'entries.*.hourly_rate' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
