<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;

class DispatchDeliveryOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['nullable', 'uuid'],
            'sales_order_id' => ['required', 'uuid'],
            'courier_name' => ['nullable', 'string', 'max:100'],
            'tracking_number' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'resolution_mode' => ['nullable', 'string', 'in:NORMAL,PARTIAL_DELIVERY,HOLD_ORDER'],
            'allocation_strategy' => ['nullable', 'string', 'in:FEFO,FIFO'],
            'lines' => ['nullable', 'array', 'min:1', 'max:200'],
            'lines.*.sales_order_line_id' => ['required_with:lines', 'uuid', 'distinct'],
            'lines.*.qty' => ['required_with:lines', 'numeric', 'gt:0'],
            'lines.*.batch_id' => ['nullable', 'uuid'],
            'lines.*.bin_id' => ['nullable', 'uuid'],
        ];
    }
}
