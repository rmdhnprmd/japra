<?php

declare(strict_types=1);

namespace App\Http\Requests\Assets;

use Illuminate\Foundation\Http\FormRequest;

final class StoreAssetDisposalRequest extends FormRequest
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
            'disposal_reason' => ['required', 'string', 'in:SCRAPPED,SOLD,LOST'],
            'disposal_date' => ['nullable', 'date_format:Y-m-d'],
            'disposal_proceeds' => ['nullable', 'numeric', 'min:0'],
            'settlement_coa_code' => ['nullable', 'string', 'in:1101,1102,1120'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
