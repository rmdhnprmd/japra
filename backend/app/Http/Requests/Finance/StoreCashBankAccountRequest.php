<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class StoreCashBankAccountRequest extends FormRequest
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
            'coa_id' => ['nullable', 'uuid'],
            'coa_code' => ['nullable', 'string', 'max:30'],
            'name' => ['required', 'string', 'max:120'],
            'account_type' => ['required', 'string', 'in:CASH,BANK,XENDIT_CLEARING'],
            'bank_name' => ['nullable', 'string', 'max:100'],
            'account_number' => ['nullable', 'string', 'max:60'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'opening_balance' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
