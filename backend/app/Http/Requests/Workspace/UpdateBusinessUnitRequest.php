<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use Illuminate\Foundation\Http\FormRequest;

class UpdateBusinessUnitRequest extends FormRequest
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
            'name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'brand_name' => ['nullable', 'string', 'max:150'],
            'logo_data_url' => ['nullable', 'string', 'max:3200000'],
            'status' => ['sometimes', 'string', 'in:ACTIVE,ARCHIVED'],
        ];
    }
}

