<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use Illuminate\Foundation\Http\FormRequest;

class RegisterAuditorEmailRequest extends FormRequest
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
            'auditor_email' => ['required', 'email:rfc', 'max:255'],
            'online_pin' => ['nullable', 'string'],
        ];
    }
}

