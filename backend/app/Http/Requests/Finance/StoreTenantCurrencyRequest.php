<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

final class StoreTenantCurrencyRequest extends FormRequest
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
            'currency_code' => ['required', 'string', 'size:3', 'alpha'],
            'name' => ['required', 'string', 'max:80'],
            'symbol' => ['nullable', 'string', 'max:12'],
            'decimal_places' => ['nullable', 'integer', 'min:0', 'max:4'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }
}
