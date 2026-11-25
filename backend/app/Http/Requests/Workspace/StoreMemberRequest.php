<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class StoreMemberRequest extends FormRequest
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
            'full_name' => ['required', 'string', 'min:2', 'max:150'],
            'branch_id' => ['nullable', 'uuid'],
            ...SharedRules::roleSelection(),
            'has_export_permission' => ['sometimes', 'boolean'],
            'credential_method' => ['required', 'string', 'in:EMAIL,DIRECT_STAFF_ID'],
            'email' => ['nullable', 'email', 'max:255'],
            'staff_id' => ['nullable', 'string', 'min:2', 'max:60', 'regex:/^[A-Za-z0-9._-]+$/'],
            'username' => ['nullable', 'string', 'min:2', 'max:80', 'regex:/^[A-Za-z0-9._-]+$/'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
            'pos_pin' => ['nullable', 'string', SharedRules::POS_PIN_REGEX],
        ];
    }
}

