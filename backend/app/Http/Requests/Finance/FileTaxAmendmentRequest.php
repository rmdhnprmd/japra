<?php

declare(strict_types=1);

namespace App\Http\Requests\Finance;

use Illuminate\Foundation\Http\FormRequest;

class FileTaxAmendmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'bpe_number' => ['required', 'string', 'min:4', 'max:120'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}

