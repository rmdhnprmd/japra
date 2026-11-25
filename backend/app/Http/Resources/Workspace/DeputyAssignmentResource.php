<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\DeputyAssignment;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read DeputyAssignment $resource
 */
class DeputyAssignmentResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $assignment = $this->resource;

        return [
            'id' => $assignment->id,
            'status' => $assignment->status,
            'is_currently_active' => $assignment->isEffectivelyActive(),
            'starts_at' => $assignment->starts_at?->toIso8601String(),
            'ends_at' => $assignment->ends_at?->toIso8601String(),
            'grant_payroll_final' => $assignment->grant_payroll_final,
            'grant_bank_settlement' => $assignment->grant_bank_settlement,
            'delegator_name' => $assignment->delegator?->full_name,
            'deputy' => $assignment->deputy ? [
                'id' => $assignment->deputy->id,
                'full_name' => $assignment->deputy->full_name,
                'email' => $assignment->deputy->email,
                'branch_id' => $assignment->deputy->branch_id,
                'branch_name' => $assignment->deputy->branch?->name,
                'roles' => $assignment->deputy->roleCodes(),
            ] : null,
        ];
    }
}

