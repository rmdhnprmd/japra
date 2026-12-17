<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Foundation\Http\FormRequest;

final class CreateApPaymentRequest extends FormRequest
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
            'supplier_id' => ['required', 'uuid'],
            'cash_bank_account_id' => ['required', 'uuid'],
            'payment_date' => ['nullable', 'date'],
            'transfer_reference' => ['required', 'string', 'max:120'],
            'paid_amount' => ['required', 'numeric', 'gt:0'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'exchange_rate' => ['nullable', 'numeric', 'gt:0'],
            'payment_type' => ['nullable', 'string', 'in:BILL_PAYMENT,MULTI_BILL,SUPPLIER_DEPOSIT'],
            'purchase_order_id' => ['nullable', 'uuid'],
            'allow_overpayment' => ['nullable', 'boolean'],
            'pph_tax_mapping_id' => ['nullable', 'uuid'],
            'pph_tax_category' => ['nullable', 'string', 'in:PPH_23,PPH_4_2,PPH_22'],
            'pph_tax_object_code' => ['nullable', 'string', 'max:40'],
            'pph_tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'pph_dpp_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_withheld_amount' => ['nullable', 'numeric', 'min:0'],
            'pph_certificate_number' => ['nullable', 'string', 'max:80'],
            'pph_certificate_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'allocations' => ['nullable', 'array', 'max:100'],
            'allocations.*.supplier_bill_id' => ['required_with:allocations', 'uuid'],
            'allocations.*.amount' => ['required_with:allocations', 'numeric', 'gt:0'],
            'payment_proof' => PaymentProofStorageService::VALIDATION_RULES,
        ];
    }
}
