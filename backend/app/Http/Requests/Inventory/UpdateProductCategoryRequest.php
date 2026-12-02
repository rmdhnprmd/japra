<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use App\Models\ProductCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateProductCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'string', 'max:80'],
            'slug' => ['sometimes', 'nullable', 'string', 'max:100'],
            'icon_key' => ['sometimes', 'nullable', 'string', Rule::in(ProductCategory::ICON_KEYS)],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
        ];
    }
}
