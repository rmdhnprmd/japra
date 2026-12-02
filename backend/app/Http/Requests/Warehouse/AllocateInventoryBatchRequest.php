<?php

declare(strict_types=1);

namespace App\Http\Requests\Warehouse;

use Illuminate\Foundation\Http\FormRequest;

final class AllocateInventoryBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'uuid'],
            'product_id' => ['required', 'uuid'],
            'qty' => ['required', 'numeric', 'gt:0'],
            'strategy' => ['nullable', 'in:FEFO,FIFO'],
            'dry_run' => ['nullable', 'boolean'],
            'exclude_expired' => ['nullable', 'boolean'],
            'reference_type' => ['nullable', 'string', 'max:30'],
            'reference_id' => ['nullable', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
