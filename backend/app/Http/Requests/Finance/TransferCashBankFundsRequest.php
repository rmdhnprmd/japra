<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class TransferCashBankFundsRequest extends FormRequest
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
            'source_account_id' => ['required', 'uuid'],
            'destination_account_id' => ['required', 'uuid', 'different:source_account_id'],
            'amount' => ['required', 'numeric', 'gt:0'],
            'transfer_date' => ['nullable', 'date'],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
            'cost_center_id' => ['nullable', 'uuid'],
            'department_id' => ['nullable', 'uuid'],
            'project_id' => ['nullable', 'uuid'],
        ];
    }
}
