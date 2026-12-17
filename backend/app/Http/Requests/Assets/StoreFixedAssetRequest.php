<?php

declare(strict_types=1);

namespace App\Http\Requests\Assets;

use Illuminate\Foundation\Http\FormRequest;

final class StoreFixedAssetRequest extends FormRequest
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
            'branch_id' => ['nullable', 'uuid'],
            'asset_code' => ['nullable', 'string', 'max:60'],
            'asset_tag' => ['nullable', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:180'],
            'category' => ['nullable', 'string', 'max:80'],
            'location_label' => ['nullable', 'string', 'max:150'],
            'serial_number' => ['nullable', 'string', 'max:120'],
            'acquisition_date' => ['required', 'date_format:Y-m-d'],
            'in_service_date' => ['nullable', 'date_format:Y-m-d'],
            'acquisition_cost' => ['required', 'numeric', 'gt:0'],
            'salvage_value' => ['nullable', 'numeric', 'min:0'],
            'useful_life_months' => ['required', 'integer', 'min:1', 'max:600'],
            'depreciation_method' => ['nullable', 'string', 'in:STRAIGHT_LINE,DECLINING_BALANCE,UNITS_OF_PRODUCTION'],
            'total_units' => ['nullable', 'numeric', 'gt:0'],
            'fiscal_group' => ['nullable', 'string', 'in:KEL_1,KEL_2,KEL_3,KEL_4,BANGUNAN_PERMANEN,BANGUNAN_NON_PERMANEN'],
            'fiscal_depreciation_method' => ['nullable', 'string', 'in:FISCAL_STRAIGHT_LINE,FISCAL_DECLINING_BALANCE'],
            'activate_immediately' => ['nullable', 'boolean'],
            'supplier_id' => ['nullable', 'uuid'],
            'supplier_bill_id' => ['nullable', 'uuid'],
            'funding_coa_code' => ['nullable', 'string', 'in:1101,1102,2101,3999'],
            'skip_acquisition_journal' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
