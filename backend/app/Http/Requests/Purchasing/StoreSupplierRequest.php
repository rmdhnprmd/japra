<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class StoreSupplierRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:60'],
            'name' => ['required', 'string', 'max:200'],
            'avatar_data_url' => ['nullable', 'string', 'max:3200000'],
            'pic_name' => ['required', 'string', 'max:150'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'tax_id_npwp' => ['nullable', 'string', 'max:40'],
            'address' => ['required', 'string', 'max:500'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'bank_code' => ['nullable', 'string', 'max:30'],
            'bank_account_number' => ['nullable', 'string', 'max:60'],
            'bank_account_holder' => ['nullable', 'string', 'max:150'],
        ];
    }
}
