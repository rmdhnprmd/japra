<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'customer_id' => ['nullable', 'uuid'],
            'sales_order_id' => ['nullable', 'uuid'],
            'name' => ['sometimes', 'string', 'min:2', 'max:180'],
            'contract_reference' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
            'budget_hours' => ['sometimes', 'numeric', 'min:0'],
            'cost_budget_amount' => ['sometimes', 'numeric', 'min:0'],
            'contract_value' => ['sometimes', 'numeric', 'min:0'],
            'default_hourly_rate' => ['sometimes', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
        ];
    }
}
