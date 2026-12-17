<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Http\Requests\SharedRules;
use Illuminate\Foundation\Http\FormRequest;

class StoreBranchRequest extends FormRequest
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
            'business_unit_id' => ['required', 'uuid'],
            'code' => ['required', 'string', 'min:2', 'max:32', 'regex:/^[A-Za-z0-9_-]+$/'],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone_number' => ['nullable', 'string', 'max:40'],
            'timezone' => ['required', 'string', SharedRules::INDONESIA_TIMEZONES],
            'tax_scheme' => ['sometimes', 'string', 'in:NONE,PPN,PB1'],
            'service_charge_rate' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'is_tax_inclusive' => ['sometimes', 'boolean'],
            'use_bins' => ['sometimes', 'boolean'],
            'active_modules' => ['sometimes', 'array'],
            'active_modules.*' => ['string', 'max:50'],
            'active_roles' => ['sometimes', 'array'],
            'active_roles.*' => ['string', 'max:60'],
        ];
    }
}
