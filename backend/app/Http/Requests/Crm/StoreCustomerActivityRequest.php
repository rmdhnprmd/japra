<?php

declare(strict_types=1);

namespace App\Http\Requests\Crm;

use Illuminate\Foundation\Http\FormRequest;

final class StoreCustomerActivityRequest extends FormRequest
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
            'customer_id' => ['required', 'uuid'],
            'branch_id' => ['nullable', 'uuid'],
            'activity_type' => ['required', 'string', 'in:CALL,MEETING,EMAIL,WHATSAPP,FOLLOW_UP,RETENTION_NOTE'],
            'subject' => ['required', 'string', 'max:180'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'outcome' => ['nullable', 'string', 'max:120'],
            'next_follow_up_at' => ['nullable', 'date'],
        ];
    }
}
