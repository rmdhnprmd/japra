<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;

class StoreSalesInvoiceRequest extends FormRequest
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
            'sales_order_id' => ['nullable', 'uuid'],
            'delivery_order_id' => ['nullable', 'uuid'],
            'customer_id' => ['required_without:sales_order_id', 'nullable', 'uuid'],
            'due_date' => ['required', 'date'],
            'tax_invoice_no' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'save_as_draft' => ['nullable', 'boolean'],
            'lines' => ['prohibited_unless:sales_order_id,null', 'required_without:sales_order_id', 'nullable', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['required_with:lines', 'numeric', 'min:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ];
    }
}
