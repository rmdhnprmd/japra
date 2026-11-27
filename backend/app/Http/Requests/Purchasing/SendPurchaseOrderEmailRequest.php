<?php

declare(strict_types=1);

namespace App\Http\Requests\Purchasing;

use Illuminate\Foundation\Http\FormRequest;

final class SendPurchaseOrderEmailRequest extends FormRequest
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
            'recipient_email' => ['nullable', 'email:rfc', 'max:255'],
            'custom_message' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
