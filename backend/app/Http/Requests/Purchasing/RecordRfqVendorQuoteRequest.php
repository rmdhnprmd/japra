<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class RecordRfqVendorQuoteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'supplier_id' => ['required', 'uuid'],
            'quote_status' => ['nullable', 'string', 'in:QUOTED,DECLINED,quoted,declined'],
            'quote_reference' => ['nullable', 'string', 'max:120'],
            'lead_time_days' => ['nullable', 'integer', 'min:0', 'max:3650'],
            'payment_terms_notes' => ['nullable', 'string', 'max:160'],
            'valid_until' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
            'line_quotes' => ['required_unless:quote_status,DECLINED,declined', 'nullable', 'array', 'min:1', 'max:100'],
            'line_quotes.*.rfq_line_id' => ['required_with:line_quotes', 'uuid'],
            'line_quotes.*.quoted_unit_price' => ['required_with:line_quotes', 'numeric', 'min:0'],
            'line_quotes.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
