<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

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
            'delivery_order_ids' => ['nullable', 'array', 'max:50'],
            'delivery_order_ids.*' => ['uuid'],
            'invoice_mode' => ['nullable', 'string', 'in:FULL,DO_BASED,PROGRESS_TERMIN'],
            'progress_percent' => ['nullable', 'numeric', 'gt:0', 'lte:100'],
            'progress_label' => ['nullable', 'string', 'max:120'],
            'do_lines' => ['nullable', 'array', 'max:200'],
            'do_lines.*.delivery_order_line_id' => ['required_with:do_lines', 'uuid'],
            'do_lines.*.qty' => ['required_with:do_lines', 'numeric', 'gt:0'],
            'customer_id' => ['required_without:sales_order_id', 'nullable', 'uuid'],
            'due_date' => ['required', 'date'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'tax_invoice_no' => ['nullable', 'string', 'max:100'],
            'auto_allocate_nsfp' => ['nullable', 'boolean'],
            'nsfp_allocation_id' => ['nullable', 'uuid'],
            'tax_transaction_code' => ['nullable', 'string', 'max:4'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
            'save_as_draft' => ['nullable', 'boolean'],
            'auto_resolve_price' => ['nullable', 'boolean'],
            'voucher_code' => ['nullable', 'string', 'max:50'],
            'redeemed_points' => ['nullable', 'integer', 'min:0'],
            'lines' => ['prohibited_unless:sales_order_id,null', 'required_without:sales_order_id', 'nullable', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['nullable', 'uuid'],
            'lines.*.description' => ['required_with:lines', 'string', 'max:255'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $lines = $this->input('lines');
            if (is_array($lines)) {
                foreach ($lines as $idx => $line) {
                    if (! is_array($line)) {
                        continue;
                    }
                    $hasProduct = isset($line['product_id']) && trim((string) $line['product_id']) !== '';
                    $hasPrice = array_key_exists('unit_price', $line) && $line['unit_price'] !== null && $line['unit_price'] !== '';
                    if (! $hasProduct && ! $hasPrice) {
                        $validator->errors()->add("lines.{$idx}.unit_price", 'Unit price is required for manual lines without a product.');
                    }
                }
            }

            $mode = strtoupper(trim((string) ($this->input('invoice_mode') ?? '')));
            if ($mode === 'PROGRESS_TERMIN' && ($this->input('progress_percent') === null || $this->input('progress_percent') === '')) {
                $validator->errors()->add('progress_percent', 'Progress percentage is required when invoice_mode is PROGRESS_TERMIN.');
            }
        });
    }
}
