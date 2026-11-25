<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\Branch;
use App\Models\BusinessUnit;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read BusinessUnit $resource
 */
class BusinessUnitResource extends JsonResource
{
    /**
     * @param  array<string, int|string>  $branchMemberCounts
     */
    public function __construct(
        BusinessUnit $resource,
        private readonly array $branchMemberCounts = [],
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $unit = $this->resource;

        return [
            'id' => $unit->id,
            'name' => $unit->name,
            'unit_type' => $unit->unit_type,
            'status' => $unit->status,
            'created_at' => $unit->created_at?->toIso8601String(),
            'branches' => $unit->branches->map(
                fn (Branch $branch): array => (new BranchResource(
                    $branch,
                    (int) ($this->branchMemberCounts[$branch->id] ?? 0),
                ))->resolve($request),
            )->values()->all(),
        ];
    }
}

