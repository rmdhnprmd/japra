<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Services\Auth\BuiltInRoles;
use Illuminate\Foundation\Http\FormRequest;

class DuplicateRoleRequest extends FormRequest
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
            'base_role_code' => ['required', 'string', 'in:'.implode(',', BuiltInRoles::BRANCH_BUILT_IN_CODES)],
            'name' => ['required', 'string', 'min:2', 'max:100'],
            'permission_codes' => ['sometimes', 'array', 'min:1'],
            'permission_codes.*' => ['string', 'max:100'],
        ];
    }
}

