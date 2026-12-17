<?php

declare(strict_types=1);

namespace App\Http\Requests\Sales;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:200'],
            'customer_group_id' => ['nullable', 'uuid'],
            'avatar_data_url' => ['nullable', 'string', 'max:3200000'],
            'pic_name' => ['sometimes', 'required', 'string', 'max:150'],
            'location_name' => ['nullable', 'string', 'max:100'],
            'contact_email' => ['sometimes', 'required', 'email', 'max:255'],
            'phone_number' => ['sometimes', 'required', 'string', 'max:40'],
            'tax_id_npwp' => ['nullable', 'string', 'max:40'],
            'payment_terms_days' => ['sometimes', 'integer', 'min:0', 'max:365'],
            'credit_limit' => ['sometimes', 'numeric', 'min:0'],
            'address' => ['nullable', 'string', 'max:500'],
        ];
    }
}
