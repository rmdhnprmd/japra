<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class StoreLandedCostRequest extends FormRequest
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
            'voucher_date' => ['nullable', 'date'],
            'allocation_method' => ['required', 'string', 'in:BY_VALUE,BY_QTY,BY_WEIGHT,EQUAL'],
            'supplier_bill_id' => ['nullable', 'uuid'],
            'expense_coa_id' => ['nullable', 'uuid'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'total_cost' => ['nullable', 'numeric', 'gt:0'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
            'grn_ids' => ['required', 'array', 'min:1', 'max:50'],
            'grn_ids.*' => ['required', 'uuid'],
            'cost_components' => ['nullable', 'array', 'min:1', 'max:20'],
            'cost_components.*.type' => ['required_with:cost_components', 'string', 'max:40'],
            'cost_components.*.description' => ['nullable', 'string', 'max:160'],
            'cost_components.*.amount' => ['required_with:cost_components', 'numeric', 'gt:0'],
        ];
    }
}
