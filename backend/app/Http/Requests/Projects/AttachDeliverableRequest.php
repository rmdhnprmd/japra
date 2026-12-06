<?php

declare(strict_types=1);

namespace App\Http\Requests\Projects;

use Illuminate\Foundation\Http\FormRequest;

class AttachDeliverableRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'file' => ['nullable', 'file', 'max:5120', 'mimes:pdf,png,jpg,jpeg,webp,doc,docx,xls,xlsx,txt,zip'],
            'file_name' => ['nullable', 'string', 'max:180'],
            'file_path' => ['nullable', 'string', 'max:255'],
            'storage_key' => ['nullable', 'string', 'max:255'],
            'mime_type' => ['nullable', 'string', 'max:100'],
            'file_size' => ['nullable', 'integer', 'min:0'],
            'progress_pct' => ['nullable', 'integer', 'min:0', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
