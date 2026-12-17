<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ReceiveBranchTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'shortage_resolution' => ['nullable', Rule::in(['ESCALATE_SHORTAGE', 'LOGISTICS_CLAIM', 'SHRINKAGE_WRITE_OFF'])],
            'over_receive_resolution' => ['nullable', Rule::in(['RETURN_EXCESS', 'ACCEPT_EXCESS'])],
            'resolution_notes' => ['nullable', 'string', 'max:500'],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*.line_id' => ['required', 'uuid'],
            'lines.*.received_qty' => ['required', 'numeric', 'min:0'],
            'lines.*.bin_id' => ['nullable', 'uuid'],
            'lines.*.batch_number' => ['nullable', 'string', 'max:64'],
            'lines.*.expiry_date' => ['nullable', 'date'],
        ];
    }
}
