<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateSupplierBillRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['sometimes', 'required', 'uuid'],
            'purchase_order_id' => ['nullable', 'uuid'],
            'vendor_invoice_no' => ['nullable', 'string', 'max:100'],
            'tax_invoice_no' => ['nullable', 'string', 'max:100'],
            'is_vat_creditable' => ['nullable', 'boolean'],
            'pph_tax_mapping_id' => ['nullable', 'uuid'],
            'pph_tax_category' => ['nullable', 'string', 'in:PPH_23,PPH_4_2,PPH_22'],
            'pph_tax_object_code' => ['nullable', 'string', 'max:40'],
            'pph_tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'pph_dpp_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_withheld_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_certificate_number' => ['nullable', 'string', 'max:80'],
            'pph_certificate_date' => ['nullable', 'date'],
            'attachment_key' => ['nullable', 'string', 'max:255'],
            'due_date' => ['sometimes', 'required', 'date'],
            'currency_code' => ['sometimes', 'nullable', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'nullable', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string', 'max:500'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
            'lines' => ['sometimes', 'array', 'min:1', 'max:100'],
            'lines.*.purchase_order_line_id' => ['nullable', 'uuid'],
            'lines.*.product_id' => ['nullable', 'uuid'],
            'lines.*.project_id' => ['nullable', 'uuid'],
            'lines.*.line_category' => ['nullable', 'string', 'in:INVENTORY,EXPENSE,ASSET_CAPEX'],
            'lines.*.is_asset_capex' => ['nullable', 'boolean'],
            'lines.*.capex_asset_coa_code' => ['nullable', 'string', 'max:30'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ];
    }
}
