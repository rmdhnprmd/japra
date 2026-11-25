<?php

declare(strict_types=1);

namespace App\Http\Requests\Hr;

use Illuminate\Foundation\Http\FormRequest;

class AuditorOversightDecisionRequest extends FormRequest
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
            'decision' => ['required', 'string', 'in:APPROVE,REJECT,approve,reject'],
            'reason' => ['nullable', 'string', 'max:1000'],
            'turnstile_token' => ['nullable', 'string', 'max:2048'],
        ];
    }
}
