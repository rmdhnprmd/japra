<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectRequest extends FormRequest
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
            'customer_id' => ['nullable', 'uuid'],
            'sales_order_id' => ['nullable', 'uuid'],
            'project_code' => ['nullable', 'string', 'max:60'],
            'name' => ['required', 'string', 'min:2', 'max:180'],
            'contract_reference' => ['nullable', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:2000'],
            'budget_hours' => ['nullable', 'numeric', 'min:0'],
            'cost_budget_amount' => ['nullable', 'numeric', 'min:0'],
            'contract_value' => ['nullable', 'numeric', 'min:0'],
            'default_hourly_rate' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'due_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:start_date'],
            'members' => ['nullable', 'array'],
            'members.*.user_id' => ['required_with:members', 'uuid'],
            'members.*.role_label' => ['nullable', 'string', 'max:80'],
            'members.*.hourly_billing_rate' => ['nullable', 'numeric', 'min:0'],
            'members.*.cost_rate_per_hour' => ['nullable', 'numeric', 'min:0'],
            'members.*.internal_cost_rate' => ['nullable', 'numeric', 'min:0'],
            'milestones' => ['nullable', 'array'],
            'milestones.*.milestone_code' => ['nullable', 'string', 'max:60'],
            'milestones.*.title' => ['required_with:milestones', 'string', 'min:2', 'max:180'],
            'milestones.*.description' => ['nullable', 'string', 'max:1000'],
            'milestones.*.due_date' => ['nullable', 'date_format:Y-m-d'],
            'milestones.*.progress_pct' => ['nullable', 'integer', 'min:0', 'max:100'],
            'milestones.*.billing_amount' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
