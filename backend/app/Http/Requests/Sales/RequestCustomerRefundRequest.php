<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Foundation\Http\FormRequest;

class RequestCustomerRefundRequest extends FormRequest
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
        if ($this->has('reason') && is_string($this->input('reason'))) {
            $updates['reason'] = trim($this->input('reason'));
        }
        if ($updates !== []) {
            $this->merge($updates);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'cash_bank_account_id' => ['required', 'uuid'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'refund_date' => ['nullable', 'date'],
            'transfer_reference' => ['nullable', 'string', 'max:120'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'payment_proof' => PaymentProofStorageService::VALIDATION_RULES,
        ];
    }
}
