<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectTimesheetRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'project_id' => ['required', 'uuid'],
            'user_id' => ['nullable', 'uuid'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.milestone_id' => ['nullable', 'uuid'],
            'entries.*.work_date' => ['required', 'date_format:Y-m-d'],
            'entries.*.task_title' => ['required', 'string', 'min:2', 'max:180'],
            'entries.*.activity_notes' => ['required', 'string', 'min:2', 'max:1000'],
            'entries.*.hours' => ['required', 'numeric', 'gt:0', 'max:24'],
            'entries.*.is_billable' => ['required', 'boolean'],
            'entries.*.hourly_rate' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
