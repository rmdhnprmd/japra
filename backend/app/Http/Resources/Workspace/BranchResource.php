<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\Branch;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Branch $resource
 */
class BranchResource extends JsonResource
{
    public function __construct(
        Branch $resource,
        private readonly int $memberCount = 0,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $branch = $this->resource;

        return [
            'id' => $branch->id,
            'business_unit_id' => $branch->business_unit_id,
            'code' => $branch->code,
            'name' => $branch->name,
            'address' => $branch->address,
            'phone_number' => $branch->phone_number,
            'timezone' => $branch->timezone,
            'tax_scheme' => $branch->tax_scheme,
            'service_charge_rate' => $branch->service_charge_rate,
            'is_tax_inclusive' => $branch->is_tax_inclusive,
            'active_modules' => $branch->active_modules ?? [],
            'active_roles' => $branch->active_roles ?? [],
            'offline_sales_limit_hours' => $branch->offline_sales_limit_hours,
            'use_bins' => (bool) ($branch->use_bins ?? false),
            'status' => $branch->status,
            'member_count' => $this->memberCount,
        ];
    }
}
