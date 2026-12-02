<?php

declare(strict_types=1);

namespace App\Http\Requests\Approvals;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class ResubmitApprovalRequest extends FormRequest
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
            'version' => ['required', 'integer', 'min:1'],
            'amount' => SharedRules::monetaryAmount(required: false),
            'subject_summary' => ['sometimes', 'string', 'max:500'],
            'resubmit_notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}

