<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class DisbursePayrollRequest extends FormRequest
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
            'cash_bank_account_id' => ['required', 'uuid'],
            'posting_date' => ['nullable', 'date'],
            'payment_channel' => ['nullable', 'string', 'in:XENPAYOUTS,BANK_TRANSFER,BANK_FILE_EXPORT'],
            'bank_export_format' => ['nullable', 'string', 'in:BCA_KLIKBISNIS,MANDIRI_MCM,BNI,BRI'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
