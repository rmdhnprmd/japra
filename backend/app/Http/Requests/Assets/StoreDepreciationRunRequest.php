<?php

declare(strict_types=1);

namespace App\Http\Requests\Assets;

use Illuminate\Foundation\Http\FormRequest;

final class StoreDepreciationRunRequest extends FormRequest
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
            'branch_id' => ['nullable', 'uuid'],
            'period_year_month' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'posting_date' => ['nullable', 'date_format:Y-m-d'],
            'verify_immediately' => ['nullable', 'boolean'],
            'units_by_asset' => ['nullable', 'array'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
