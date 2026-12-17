<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Services\Sales\SalesDocumentSupportService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateSalesOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'payment_terms_type' => ['sometimes', 'string', 'in:CASH,CREDIT'],
            'has_special_discount' => ['sometimes', 'boolean'],
            'currency_code' => ['sometimes', 'nullable', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'nullable', 'numeric', 'gt:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'auto_resolve_price' => ['nullable', 'boolean'],
            'lines' => ['sometimes', 'array', 'min:1'],
            'lines.*.product_id' => ['required_with:lines', 'uuid'],
            'lines.*.uom_name' => ['nullable', 'string', 'max:30'],
            'lines.*.ordered_qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.discount_amount' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ];
    }

    /** @return array<int, callable(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                SalesDocumentSupportService::validateLineDiscounts($validator, $this->input('lines'), 'ordered_qty');
            },
        ];
    }
}
