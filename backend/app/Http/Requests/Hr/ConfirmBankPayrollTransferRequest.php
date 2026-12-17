<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class ConfirmBankPayrollTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'manual_transfer_reference' => ['nullable', 'string', 'max:120'],
            'failed_item_ids' => ['nullable', 'array'],
            'failed_item_ids.*' => ['uuid'],
            'failure_reason' => ['nullable', 'string', 'max:250'],
        ];
    }
}
