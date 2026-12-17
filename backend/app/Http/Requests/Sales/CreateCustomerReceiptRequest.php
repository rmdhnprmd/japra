<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class CreateCustomerReceiptRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $updates = [];
        if ($this->has('allow_overpayment') && ! is_bool($this->input('allow_overpayment'))) {
            $parsed = filter_var($this->input('allow_overpayment'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($parsed !== null) {
                $updates['allow_overpayment'] = $parsed;
            }
        }
        if (is_string($this->input('allocations'))) {
            $decoded = json_decode($this->input('allocations'), true);
            if (is_array($decoded)) {
                $updates['allocations'] = $decoded;
            }
        }
        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'customer_id' => ['required', 'uuid'],
            'cash_bank_account_id' => ['required', 'uuid'],
            'payment_date' => ['nullable', 'date'],
            'transfer_reference' => ['required', 'string', 'max:120'],
            'received_amount' => ['required', 'numeric', 'gt:0'],
            'pph_withheld_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_tax_category' => ['nullable', 'string', 'in:PPH_23,PPH_4_2'],
            'pph_tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'pph_certificate_number' => ['nullable', 'string', 'max:100'],
            'pph_certificate_date' => ['nullable', 'date'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'receipt_type' => ['nullable', 'string', 'in:INVOICE_PAYMENT,MULTI_INVOICE,CUSTOMER_DEPOSIT'],
            'sales_order_id' => ['nullable', 'uuid'],
            'allow_overpayment' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'allocations' => ['nullable', 'array', 'max:100'],
            'allocations.*.sales_invoice_id' => ['required_with:allocations', 'uuid'],
            'allocations.*.amount' => ['required_with:allocations', 'numeric', 'gt:0'],
            'payment_proof' => PaymentProofStorageService::VALIDATION_RULES,
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $pphAmount = (float) ($this->input('pph_withheld_amount') ?? 0);
            if ($pphAmount > 0.0001) {
                $cat = strtoupper(trim((string) ($this->input('pph_tax_category') ?? '')));
                if (! in_array($cat, ['PPH_23', 'PPH_4_2'], true)) {
                    $validator->errors()->add('pph_tax_category', 'Tax category (PPH_23 or PPH_4_2) is required when PPh withholding amount is greater than 0.');
                }
                if (trim((string) ($this->input('pph_certificate_number') ?? '')) === '') {
                    $validator->errors()->add('pph_certificate_number', 'Bukti Potong number is required when PPh withholding amount is greater than 0.');
                }
            }
        });
    }
}
