<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Foundation\Http\FormRequest;

class UpsertChannelSkuMappingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'connection_id' => ['required', 'uuid'],
            'external_sku_id' => ['required', 'string', 'max:120'],
            'external_variant_id' => ['nullable', 'string', 'max:120'],
            'product_id' => ['required', 'uuid'],
            'product_uom_id' => ['nullable', 'uuid'],
        ];
    }
}
