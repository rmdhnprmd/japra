<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ForceDecommissionDeviceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'online_pin' => ['required', 'string', 'digits_between:6,8'],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'expected_unreconciled_cash' => ['nullable', 'numeric', 'min:0', 'max:1000000000'],
        ];
    }
}
