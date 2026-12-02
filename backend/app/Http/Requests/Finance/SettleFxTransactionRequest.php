<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

final class SettleFxTransactionRequest extends FormRequest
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
            'settlement_rate' => ['nullable', 'numeric', 'gt:0'],
            'settlement_date' => ['nullable', 'date'],
        ];
    }
}
