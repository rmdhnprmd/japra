<?php

declare(strict_types=1);

namespace App\Http\Requests\Profile;

use Illuminate\Foundation\Http\FormRequest;

class UpdateContactRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('email')) {
            $email = $this->input('email');
            if (is_string($email)) {
                $normalizedEmail = strtolower(trim($email));
                $this->merge([
                    'email' => $normalizedEmail === '' ? null : $normalizedEmail,
                ]);
            }
        }

        if ($this->has('phone_number')) {
            $phone = $this->input('phone_number');
            if (is_string($phone)) {
                $normalizedPhone = trim($phone);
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
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'phone_number' => ['sometimes', 'nullable', 'string', 'max:40'],
        ];
    }
}
