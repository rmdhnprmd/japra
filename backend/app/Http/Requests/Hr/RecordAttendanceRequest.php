<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class RecordAttendanceRequest extends FormRequest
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
            'source' => ['sometimes', 'in:MANUAL,CSV_IMPORT,TIMESHEET'],
            'records' => ['required', 'array', 'min:1', 'max:200'],
            'records.*.employee_id' => ['required', 'uuid'],
            'records.*.attendance_date' => ['required', 'date'],
            'records.*.status' => ['required', 'in:PRESENT,LATE,ABSENT,LEAVE,SICK,HALF_DAY'],
            'records.*.clock_in_at' => ['nullable', 'date'],
            'records.*.clock_out_at' => ['nullable', 'date'],
            'records.*.overtime_hours' => ['sometimes', 'numeric', 'min:0', 'max:24'],
            'records.*.notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
