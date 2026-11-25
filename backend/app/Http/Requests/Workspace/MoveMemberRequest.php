<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class MoveMemberRequest extends FormRequest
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
            'destination_branch_id' => ['required', 'uuid'],
            ...SharedRules::roleSelection(minOne: true),
            'online_pin' => ['required', 'string', SharedRules::ONLINE_PIN_REGEX],
        ];
    }
}

