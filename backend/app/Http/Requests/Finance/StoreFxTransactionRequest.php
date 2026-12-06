<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreFxTransactionRequest extends FormRequest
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
        $tenantId = $this->user()?->tenant_id;

        return [
            'branch_id' => [
                'required',
                'uuid',
                Rule::exists('branches', 'id')->where('tenant_id', $tenantId),
            ],
            'direction' => ['required', 'string', 'in:AR,AP'],
            'reference_type' => ['nullable', 'string', 'max:30'],
            'reference_code' => ['required', 'string', 'max:80'],
            'reference_id' => ['nullable', 'uuid'],
            'counterparty_name' => ['nullable', 'string', 'max:160'],
            'currency_code' => ['required', 'string', 'size:3', 'alpha'],
            'foreign_amount' => ['required', 'numeric', 'gt:0'],
            'booking_rate' => ['nullable', 'numeric', 'gt:0'],
            'booking_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
