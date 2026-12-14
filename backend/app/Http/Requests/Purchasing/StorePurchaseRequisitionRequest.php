<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class StorePurchaseRequisitionRequest extends FormRequest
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
            'priority' => ['nullable', 'string', 'in:LOW,NORMAL,HIGH,URGENT,low,normal,high,urgent'],
            'needed_by_date' => ['nullable', 'date'],
            'department_or_cost_center' => ['nullable', 'string', 'max:120'],
            'justification' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.qty_requested' => ['required', 'numeric', 'gt:0'],
            'lines.*.estimated_unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.preferred_supplier_id' => ['nullable', 'uuid'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
