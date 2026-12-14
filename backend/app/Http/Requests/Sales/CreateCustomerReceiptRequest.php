<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Foundation\Http\FormRequest;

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
}
