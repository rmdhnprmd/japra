<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ClosePosShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'actual_closing_cash' => ['required', 'numeric', 'min:0', 'max:10000000000'],
            'variance_resolution' => ['nullable', 'string', 'in:EXPENSE_OR_OVERAGE,STAFF_RECEIVABLE'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
