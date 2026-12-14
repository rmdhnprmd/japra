<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;

class ConvertSalesQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('payment_terms_type') && is_string($this->input('payment_terms_type'))) {
            $this->merge([
                'payment_terms_type' => strtoupper(trim($this->input('payment_terms_type'))),
            ]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'payment_terms_type' => ['sometimes', 'required', 'string', 'in:CASH,CREDIT'],
        ];
    }
}
