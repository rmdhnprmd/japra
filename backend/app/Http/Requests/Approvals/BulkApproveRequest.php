<?php

declare(strict_types=1);

namespace App\Http\Requests\Approvals;

use Illuminate\Foundation\Http\FormRequest;

class BulkApproveRequest extends FormRequest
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
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.id' => ['required', 'uuid'],
            'items.*.version' => ['required', 'integer', 'min:1'],
            'decision_notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}

