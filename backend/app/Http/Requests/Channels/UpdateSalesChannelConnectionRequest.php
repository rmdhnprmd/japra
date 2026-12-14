<?php

declare(strict_types=1);

namespace App\Http\Requests\Channels;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSalesChannelConnectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'shop_name' => ['nullable', 'string', 'max:150'],
            'buffer_qty' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'status' => ['nullable', 'string', 'in:CHANNEL_CONNECTED,TOKEN_EXPIRED,DISCONNECTED'],
            'access_token' => ['nullable', 'string', 'max:2000'],
            'refresh_token' => ['nullable', 'string', 'max:2000'],
            'token_expires_at' => ['nullable', 'date'],
        ];
    }
}
