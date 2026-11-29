<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class UpdateLegalNameRequest extends FormRequest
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
            'legal_name' => ['required', 'string', 'min:2', 'max:200'],
            'online_pin' => ['required', 'string', SharedRules::ONLINE_PIN_REGEX],
            'reason' => ['nullable', 'string', 'max:250'],
        ];
    }
}
