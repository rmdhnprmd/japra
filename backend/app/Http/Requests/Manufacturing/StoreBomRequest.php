<?php

declare(strict_types=1);

namespace App\Http\Requests\Manufacturing;

use Illuminate\Foundation\Http\FormRequest;

final class StoreBomRequest extends FormRequest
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
            'bom_code' => ['required', 'string', 'max:60'],
            'name' => ['required', 'string', 'max:150'],
            'finished_product_id' => ['required', 'uuid'],
            'output_qty' => ['nullable', 'numeric', 'gt:0'],
            'status' => ['nullable', 'string', 'in:DRAFT,ACTIVE,ARCHIVED'],
            'standard_overhead_cost' => ['nullable', 'numeric', 'min:0'],
            'standard_labor_cost' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.component_product_id' => ['required', 'uuid'],
            'items.*.qty_required' => ['required', 'numeric', 'gt:0'],
            'items.*.scrap_pct' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'items.*.notes' => ['nullable', 'string', 'max:255'],
        ];
    }
}
