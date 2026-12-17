<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class RetryFailedPayoutsRequest extends FormRequest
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
            'updates' => ['nullable', 'array'],
            'updates.*.payout_item_id' => ['required_with:updates', 'uuid'],
            'updates.*.bank_code' => ['nullable', 'string', 'max:40'],
            'updates.*.bank_account_number' => ['nullable', 'string', 'max:60'],
            'updates.*.account_number' => ['nullable', 'string', 'max:60'],
            'updates.*.bank_account_holder' => ['nullable', 'string', 'max:150'],
            'updates.*.account_holder_name' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
