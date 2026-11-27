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
            'attachment_key' => ['nullable', 'string', 'max:255'],
            'due_date' => ['sometimes', 'required', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['sometimes', 'array', 'min:1', 'max:100'],
            'lines.*.purchase_order_line_id' => ['nullable', 'uuid'],
            'lines.*.product_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ];
    }
}
