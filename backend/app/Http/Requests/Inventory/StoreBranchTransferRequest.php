<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreBranchTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'origin_branch_id' => ['nullable', 'uuid'],
            'destination_branch_id' => ['required', 'uuid'],
            'transfer_scope' => ['nullable', Rule::in(['INTERNAL_UNIT', 'INTER_UNIT_REQUISITION', 'EMERGENCY_RELOCATION'])],
            'bap_attachment_key' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:500'],
            'submit_for_approval' => ['nullable', 'boolean'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.requested_qty' => ['required', 'numeric', 'gt:0'],
            'lines.*.batch_id' => ['nullable', 'uuid'],
            'lines.*.bin_id' => ['nullable', 'uuid'],
            'lines.*.destination_bin_id' => ['nullable', 'uuid'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
