<?php

declare(strict_types=1);

namespace App\Http\Resources\Workspace;

use App\Models\ApprovalRule;
use App\Services\Approvals\ApprovalRuleRegistry;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read ApprovalRule $resource
 */
class ApprovalRuleResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $rule = $this->resource;

        return [
            'id' => $rule->id,
            'transaction_type' => $rule->transaction_type,
            'manager_limit' => (float) $rule->manager_limit,
            'hard_cap' => (float) $rule->hard_cap,
            'recommended_hard_cap' => (float) $rule->manager_limit * 5.0,
            'branch_sla_business_days' => (int) $rule->branch_sla_business_days,
            'ta_sla_business_days' => (int) $rule->ta_sla_business_days,
            'governed_subject_types' => ApprovalRuleRegistry::subjectTypesForRule((string) $rule->transaction_type),
            'scope_summary' => ApprovalRuleRegistry::governedScopeSummary((string) $rule->transaction_type),
            'updated_at' => $rule->updated_at?->toIso8601String(),
        ];
    }
}
