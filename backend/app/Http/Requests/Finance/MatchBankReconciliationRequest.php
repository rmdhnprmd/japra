<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class MatchBankReconciliationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'matches' => ['nullable', 'array'],
            'matches.*.statement_line_id' => ['required_with:matches', 'uuid'],
            'matches.*.journal_entry_id' => ['nullable', 'uuid'],
            'create_adjustment_for_diff' => ['nullable', 'boolean'],
            'adjustment_notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}

