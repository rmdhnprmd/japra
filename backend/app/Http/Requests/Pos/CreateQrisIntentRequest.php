<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class CreateQrisIntentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'pos_shift_id' => ['required', 'uuid'],
            'client_generated_uuid' => ['nullable', 'uuid'],
            'customer_id' => ['nullable', 'uuid'],
            'order_type' => ['nullable', 'string', Rule::in(['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'])],
            'order_label' => ['nullable', 'string', 'max:60'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'tax_amount' => ['nullable', 'numeric', 'min:0'],
            'service_charge_amount' => ['nullable', 'numeric', 'min:0'],
            'total_amount' => ['nullable', 'numeric', 'gt:0'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.uom_name' => ['nullable', 'string', 'max:30'],
            'lines.*.qty' => ['required', 'numeric', 'gt:0'],
            'lines.*.unit_price_snapshot' => ['required', 'numeric', 'min:0'],
            'lines.*.tax_rate_snapshot' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'lines.*.discount_amount' => ['nullable', 'numeric', 'min:0'],
            'lines.*.note' => ['nullable', 'string', 'max:160'],
        ];
    }
}
