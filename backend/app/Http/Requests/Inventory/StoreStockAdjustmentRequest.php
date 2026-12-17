<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use App\Actions\Inventory\ManageStockAdjustmentAction;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreStockAdjustmentRequest extends FormRequest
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
            'adjustment_date' => ['nullable', 'date'],
            'reason_code' => ['required', 'string', Rule::in(ManageStockAdjustmentAction::REASON_CODES)],
            'notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:200'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.qty_delta' => ['required', 'numeric', 'not_in:0'],
            'lines.*.batch_id' => ['nullable', 'uuid'],
            'lines.*.bin_id' => ['nullable', 'uuid'],
            'lines.*.batch_number' => ['nullable', 'string', 'max:64'],
            'lines.*.expiry_date' => ['nullable', 'date'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
