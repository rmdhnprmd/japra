<?php

declare(strict_types=1);

namespace App\Http\Requests\Approvals;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ApprovalDecisionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer', 'min:1'],
            'decision_notes' => ['nullable', 'string', 'max:1000'],
            'online_pin' => ['nullable', 'string'],
            'override_reason' => ['nullable', 'string', 'max:500'],
            'confirm_overpayment' => ['nullable', 'boolean'],
            'settlement' => ['nullable', 'array'],
            'settlement.cash_bank_account_id' => ['nullable', 'uuid'],
            'settlement.cash_bank_account_name' => [
                Rule::requiredIf(fn (): bool => is_array($this->input('settlement')) && empty($this->input('settlement.cash_bank_account_id'))),
                'nullable',
                'string',
                'max:150',
            ],
            'settlement.payment_date' => ['required_with:settlement', 'date'],
            'settlement.transfer_reference' => ['required_with:settlement', 'string', 'max:120'],
            'settlement.proof_note' => ['nullable', 'string', 'max:255'],
        ];
    }
}
