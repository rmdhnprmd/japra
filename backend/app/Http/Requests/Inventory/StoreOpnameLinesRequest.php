<?php

declare(strict_types=1);

namespace App\Http\Requests\Inventory;

use Illuminate\Foundation\Http\FormRequest;

final class StoreOpnameLinesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'lines' => ['required', 'array', 'min:1', 'max:200'],
            'lines.*.product_id' => ['required', 'uuid'],
            'lines.*.counted_qty' => ['required', 'numeric', 'min:0'],
            'lines.*.counted_at' => ['nullable', 'date'],
            'lines.*.notes' => ['nullable', 'string', 'max:300'],
        ];
    }
}
