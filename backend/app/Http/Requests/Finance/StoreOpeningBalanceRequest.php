<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class StoreOpeningBalanceRequest extends FormRequest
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
            'posting_date' => ['required', 'date'],
            'description' => ['nullable', 'string', 'max:500'],
            'csv_content' => ['required_without:entries', 'nullable', 'string'],
            'entries' => ['required_without:csv_content', 'nullable', 'array', 'min:1'],
            'entries.*.coa_code' => ['required_without:entries.*.coa_id', 'nullable', 'string', 'max:30'],
            'entries.*.coa_id' => ['required_without:entries.*.coa_code', 'nullable', 'uuid'],
            'entries.*.debit' => ['nullable', 'numeric', 'min:0'],
            'entries.*.credit' => ['nullable', 'numeric', 'min:0'],
            'entries.*.memo' => ['nullable', 'string', 'max:255'],
        ];
    }
}

