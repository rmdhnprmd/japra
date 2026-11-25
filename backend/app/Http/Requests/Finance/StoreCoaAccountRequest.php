<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class StoreCoaAccountRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:30'],
            'name' => ['required', 'string', 'max:150'],
            'account_type' => ['required', 'string', 'in:ASSET,LIABILITY,EQUITY,REVENUE,COGS,EXPENSE'],
            'is_interbranch_clearing' => ['nullable', 'boolean'],
        ];
    }
}

