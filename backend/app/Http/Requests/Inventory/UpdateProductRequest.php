<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateProductRequest extends FormRequest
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
            'category_id' => ['nullable', 'uuid'],
            'name' => ['sometimes', 'string', 'max:200'],
            'short_description' => ['nullable', 'string', 'max:160'],
            'image_data_url' => ['nullable', 'string', 'max:3200000'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'base_uom' => ['sometimes', 'string', 'max:30'],
            'default_sell_price' => ['sometimes', 'numeric', 'min:0'],
            'tax_rate' => ['sometimes', 'numeric', 'min:0', 'max:1'],
            'is_stock_tracked' => ['sometimes', 'boolean'],
            'track_batches' => ['sometimes', 'boolean'],
            'track_batch_expiry' => ['sometimes', 'boolean'],
            'use_bins' => ['sometimes', 'boolean'],
            'valuation_method' => ['nullable', 'string', 'in:AVCO,FIFO,STANDARD'],
            'standard_cost' => ['sometimes', 'numeric', 'min:0'],
            'unit_weight_kg' => ['sometimes', 'numeric', 'min:0'],
            'min_reorder_level' => ['sometimes', 'numeric', 'min:0'],
            'rack_location' => ['nullable', 'string', 'max:60'],
            'branch_sell_price_override' => ['nullable', 'numeric', 'min:0'],
            'uoms' => ['sometimes', 'array', 'max:10'],
            'uoms.*.uom_name' => ['required_with:uoms', 'string', 'max:30'],
            'uoms.*.conversion_to_base' => ['required_with:uoms', 'numeric', 'gt:0'],
            'uoms.*.barcode' => ['nullable', 'string', 'max:100'],
            'uoms.*.sell_price_override' => ['nullable', 'numeric', 'min:0'],
        ];
    }
}
