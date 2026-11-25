<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class StoreDeputyRequest extends FormRequest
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
            'deputy_user_id' => ['required', 'uuid'],
            'starts_at' => ['required', 'date'],
            'ends_at' => ['required', 'date', 'after:starts_at'],
            'grant_payroll_final' => ['sometimes', 'boolean'],
            'grant_bank_settlement' => ['sometimes', 'boolean'],
            'online_pin' => ['required', 'string', SharedRules::ONLINE_PIN_REGEX],
        ];
    }
}

