<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ResolveSyncFailedItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'resolution_action' => ['required', 'string', 'in:RETRY_MASTER_SYNC,EDIT_RESUBMIT,DISCARD_SUSPENSE'],
            'line_mappings' => ['nullable', 'array'],
            'line_mappings.*.product_id' => ['nullable', 'uuid'],
            'line_mappings.*.sku' => ['nullable', 'string', 'max:80'],
            'line_mappings.*.uom_name' => ['nullable', 'string', 'max:30'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
