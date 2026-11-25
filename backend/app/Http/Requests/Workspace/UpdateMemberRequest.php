<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class UpdateMemberRequest extends FormRequest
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
            'full_name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'has_export_permission' => ['sometimes', 'boolean'],
            ...SharedRules::roleSelection(minOne: true),
        ];
    }
}

