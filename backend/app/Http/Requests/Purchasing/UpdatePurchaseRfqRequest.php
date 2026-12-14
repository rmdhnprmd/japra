<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class UpdatePurchaseRfqRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'purchase_requisition_id' => ['nullable', 'uuid'],
            'title' => ['required', 'string', 'max:160'],
            'submission_deadline' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
            'supplier_ids' => ['required', 'array', 'min:1', 'max:30'],
            'supplier_ids.*' => ['required', 'uuid'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.qty_requested' => ['required', 'numeric', 'gt:0'],
            'lines.*.target_unit_price' => ['nullable', 'numeric', 'min:0'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
