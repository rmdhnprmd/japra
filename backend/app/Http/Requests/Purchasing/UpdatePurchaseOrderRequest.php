<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class UpdatePurchaseOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['sometimes', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
            'expected_delivery_date' => ['nullable', 'date'],
            'currency_code' => ['sometimes', 'nullable', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'nullable', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['sometimes', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required_with:lines', 'uuid'],
            'lines.*.project_id' => ['nullable', 'uuid'],
            'lines.*.line_category' => ['nullable', 'string', 'in:INVENTORY,EXPENSE,ASSET_CAPEX'],
            'lines.*.is_asset_capex' => ['nullable', 'boolean'],
            'lines.*.capex_asset_coa_code' => ['nullable', 'string', 'max:30'],
            'lines.*.uom_name' => ['nullable', 'string', 'max:30'],
            'lines.*.conversion_to_base' => ['nullable', 'numeric', 'gt:0'],
            'lines.*.ordered_qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
