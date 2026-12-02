<?php

declare(strict_types=1);

namespace App\Http\Requests\Warehouse;

use Illuminate\Foundation\Http\FormRequest;

final class TransferBatchBinRequest extends FormRequest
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
            'to_bin_id' => ['required', 'uuid'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
