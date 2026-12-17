<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class PayApRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['nullable', 'numeric', 'gt:0'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'cash_bank_account_id' => ['required', 'uuid'],
            'payment_date' => ['nullable', 'date'],
            'transfer_reference' => ['required', 'string', 'max:120'],
            'pph_tax_mapping_id' => ['nullable', 'uuid'],
            'pph_tax_category' => ['nullable', 'string', 'in:PPH_23,PPH_4_2,PPH_22'],
            'pph_tax_object_code' => ['nullable', 'string', 'max:40'],
            'pph_tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'pph_dpp_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_withheld_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_certificate_number' => ['nullable', 'string', 'max:80'],
            'pph_certificate_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
            'payment_proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
            'payment_proof_attachment_key' => ['nullable', 'string', 'max:255'],
        ];
    }
}
