<?php

declare(strict_types=1);

namespace App\Http\Requests\Assets;

use Illuminate\Foundation\Http\FormRequest;

final class StoreMaintenanceTicketRequest extends FormRequest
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
            'asset_id' => ['required', 'uuid'],
            'schedule_id' => ['nullable', 'uuid'],
            'title' => ['required', 'string', 'max:180'],
            'issue_description' => ['nullable', 'string', 'max:2000'],
            'maintenance_type' => ['nullable', 'string', 'in:PREVENTIVE,CORRECTIVE,EMERGENCY'],
            'scheduled_date' => ['nullable', 'date_format:Y-m-d'],
            'vendor_name' => ['nullable', 'string', 'max:150'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'settlement_coa_code' => ['nullable', 'string', 'in:1101,1102,2101'],
            'initial_status' => ['nullable', 'string', 'in:OPEN,SCHEDULED'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
