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
            'voucher_code' => ['nullable', 'string', 'max:50'],
            'redeemed_points' => ['nullable', 'integer', 'min:0'],
            'qris_amount' => ['nullable', 'numeric', 'gt:0'],
            'qris_channel_id' => ['nullable', 'uuid'],
            'payments' => ['nullable', 'array', 'max:10'],
            'payments.*.pos_payment_channel_id' => ['nullable', 'uuid'],
            'payments.*.payment_method' => ['required_with:payments', 'string'],
            'payments.*.card_type' => ['nullable', 'string', 'max:20'],
            'payments.*.amount' => ['required_with:payments', 'numeric', 'gt:0'],
            'payments.*.tendered_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.change_amount' => ['nullable', 'numeric', 'min:0'],
            'payments.*.approval_code' => ['nullable', 'string', 'max:64'],
            'payments.*.rrn' => ['nullable', 'string', 'max:64'],
            'payments.*.last4' => ['nullable', 'string', 'max:4'],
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
