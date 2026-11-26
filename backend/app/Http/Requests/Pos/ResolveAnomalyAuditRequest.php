<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ResolveAnomalyAuditRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'resolution' => [
                'required',
                'string',
                'in:AUDITED_ACCEPTED,CHARGED_TO_STAFF_RECEIVABLE,RESOLVED_REFUNDED,RESOLVED_CASH_REVERSED',
            ],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
