<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class SubmitPosRefundRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'pos_order_id' => ['required', 'uuid'],
            'refund_method' => ['nullable', 'string', 'in:CASH,XENDIT_REFUND,BANK_TRANSFER'],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.pos_order_line_id' => ['required', 'uuid'],
            'lines.*.qty' => ['required', 'numeric', 'gt:0'],
            'lines.*.return_condition' => ['required', 'string', 'in:AVAILABLE_STOCK,DAMAGED_QUARANTINE'],
        ];
    }
}
