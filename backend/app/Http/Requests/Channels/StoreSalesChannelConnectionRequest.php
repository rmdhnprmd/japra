<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Foundation\Http\FormRequest;

class StoreSalesChannelConnectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'uuid'],
            'provider' => ['required', 'string', 'in:SHOPEE,TOKOPEDIA,TIKTOK_SHOP'],
            'external_shop_id' => ['required', 'string', 'max:100'],
            'shop_name' => ['nullable', 'string', 'max:150'],
            'access_token' => ['required', 'string', 'max:2000'],
            'refresh_token' => ['nullable', 'string', 'max:2000'],
            'token_expires_at' => ['nullable', 'date'],
            'buffer_qty' => ['nullable', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
