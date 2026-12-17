<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class StoreManualJournalRequest extends FormRequest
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
            'description' => ['required', 'string', 'max:500'],
            'project_id' => ['nullable', 'uuid'],
            'lines' => ['required', 'array', 'min:2'],
            'lines.*.coa_id' => ['required_without:lines.*.coa_code', 'nullable', 'uuid'],
            'lines.*.coa_code' => ['required_without:lines.*.coa_id', 'nullable', 'string', 'max:30'],
            'lines.*.debit' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'lines.*.credit' => ['nullable', 'numeric', 'min:0', 'max:999999999999'],
            'lines.*.memo' => ['nullable', 'string', 'max:255'],
            'lines.*.cost_center_id' => ['nullable', 'uuid'],
            'lines.*.department_id' => ['nullable', 'uuid'],
            'lines.*.project_id' => ['nullable', 'uuid'],
        ];
    }
}
