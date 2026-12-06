<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectMilestoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'string', 'min:2', 'max:180'],
            'description' => ['nullable', 'string', 'max:1000'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'progress_pct' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'billing_amount' => ['sometimes', 'numeric', 'min:0'],
            'status' => ['sometimes', 'string', 'in:PENDING,IN_PROGRESS'],
        ];
    }
}
