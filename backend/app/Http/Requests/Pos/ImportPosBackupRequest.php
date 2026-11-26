<?php

declare(strict_types=1);

namespace App\Http\Requests\Pos;

use Illuminate\Foundation\Http\FormRequest;

final class ImportPosBackupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'device_id' => ['required', 'uuid'],
            'quarantine_batch_id' => ['nullable', 'uuid'],
            'backup_content' => ['required', 'string', 'min:10'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
