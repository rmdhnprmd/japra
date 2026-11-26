<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class PairPosDeviceRequest extends FormRequest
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
            'device_name' => ['required', 'string', 'min:2', 'max:100'],
            'device_fingerprint' => ['required', 'string', 'min:4', 'max:255'],
            'device_public_key' => ['required', 'string', 'min:10', 'max:4096'],
            'app_version' => ['nullable', 'string', 'max:50'],
            'manager_pin' => ['nullable', 'string', 'digits:6'],
            'online_pin' => ['nullable', 'string', 'digits_between:6,8'],
        ];
    }
}
