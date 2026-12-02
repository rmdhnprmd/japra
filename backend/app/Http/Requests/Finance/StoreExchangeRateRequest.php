<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

final class StoreExchangeRateRequest extends FormRequest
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
            'from_currency' => ['required', 'string', 'size:3', 'alpha'],
            'to_currency' => ['nullable', 'string', 'size:3', 'alpha'],
            'rate' => ['required', 'numeric', 'gt:0'],
            'effective_date' => ['required', 'date'],
            'source' => ['nullable', 'string', 'in:MANUAL,BI_JISDOR,API'],
            'notes' => ['nullable', 'string', 'max:255'],
        ];
    }
}
