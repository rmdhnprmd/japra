<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class DistributePayslipsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'channels' => ['required', 'array', 'min:1'],
            'channels.*' => ['required', 'string', 'in:EMAIL,WHATSAPP'],
            'item_ids' => ['nullable', 'array'],
            'item_ids.*' => ['uuid'],
            'force_resend' => ['sometimes', 'boolean'],
            'password_mode' => ['nullable', 'string', 'in:NONE,BIRTH_DATE,NIK'],
        ];
    }
}
