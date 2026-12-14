<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Foundation\Http\FormRequest;

class VerifyArRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $updates = [];
        if ($this->has('transfer_reference') && is_string($this->input('transfer_reference'))) {
            $updates['transfer_reference'] = trim($this->input('transfer_reference'));
        }
        if ($this->has('allow_overpayment') && ! is_bool($this->input('allow_overpayment'))) {
            $parsed = filter_var($this->input('allow_overpayment'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($parsed !== null) {
                $updates['allow_overpayment'] = $parsed;
            }
        }
        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['nullable', 'numeric', 'gt:0'],
            'cash_bank_account_id' => ['required', 'uuid'],
            'payment_date' => ['nullable', 'date'],
            'transfer_reference' => ['required', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
            'allow_overpayment' => ['nullable', 'boolean'],
            'payment_proof' => PaymentProofStorageService::VALIDATION_RULES,
        ];
    }
}
