<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class StorePurchaseOrderRequest extends FormRequest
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
            'supplier_id' => ['required', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
            'expected_delivery_date' => ['nullable', 'date'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.project_id' => ['nullable', 'uuid'],
            'lines.*.line_category' => ['nullable', 'string', 'in:INVENTORY,EXPENSE,ASSET_CAPEX'],
            'lines.*.is_asset_capex' => ['nullable', 'boolean'],
            'lines.*.capex_asset_coa_code' => ['nullable', 'string', 'max:30'],
            'lines.*.uom_name' => ['nullable', 'string', 'max:30'],
            'lines.*.conversion_to_base' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.ordered_qty' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required', 'numeric', 'gt:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
