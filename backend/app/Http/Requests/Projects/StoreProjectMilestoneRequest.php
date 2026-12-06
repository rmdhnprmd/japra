<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectMilestoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'milestone_code' => ['nullable', 'string', 'max:60'],
            'title' => ['required', 'string', 'min:2', 'max:180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'sequence_no' => ['nullable', 'integer', 'min:1'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'progress_pct' => ['nullable', 'integer', 'min:0', 'max:100'],
            'billing_amount' => ['required', 'numeric', 'min:0'],
        ];
    }
}
