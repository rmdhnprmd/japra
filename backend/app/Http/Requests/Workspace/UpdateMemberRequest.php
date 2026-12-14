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

    protected function prepareForValidation(): void
    {
        $email = $this->input('email');
        if (is_string($email)) {
            $this->merge([
                'email' => strtolower(trim($email)),
            ]);
        }

        $fullName = $this->input('full_name');
        if (is_string($fullName)) {
            $this->merge([
                'full_name' => trim($fullName),
            ]);
        }

        if ($this->has('phone_number')) {
            $phoneNumber = $this->input('phone_number');
            if (is_string($phoneNumber)) {
                $normalizedPhone = trim($phoneNumber);
                $this->merge([
                    'phone_number' => $normalizedPhone === '' ? null : $normalizedPhone,
                ]);
            }
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'full_name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'email' => ['sometimes', 'required', 'email', 'max:255'],
            'phone_number' => ['sometimes', 'nullable', 'string', 'max:40'],
            'has_export_permission' => ['sometimes', 'boolean'],
            // Only used when demoting a branchless Co-Admin to branch operational roles.
            'branch_id' => ['sometimes', 'nullable', 'uuid'],
            ...SharedRules::roleSelection(minOne: false),
        ];
    }
}

