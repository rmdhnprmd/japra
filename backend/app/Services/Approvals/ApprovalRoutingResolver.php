<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Enums\RuleCode;
use App\Models\Tenant;
use App\Models\User;

/**
 * Shared SoD & Tier routing resolver used by both initial submission and resubmission.
 */
final class ApprovalRoutingResolver
{
    /**
     * @return array{0: int, 1: string, 2: ?string, 3: bool}
     */
    public function resolve(
        ApprovalWorkflowService $workflow,
        Tenant $tenant,
        User $maker,
        string $branchId,
        float $amount,
        float $managerLimit,
        float $hardCap,
        bool $isPayrollFinal,
        bool $isPeriodReopen,
    ): array {
        $maker->loadMissing('roles');

        $hasIndependentBranchManager = $workflow->hasIndependentBranchManager($tenant->id, $branchId, $maker->id);

        if ($isPayrollFinal || $isPeriodReopen) {
            return [2, 'ESCALATED', null, false];
        }

        if ($amount > $hardCap) {
            return [2, 'ESCALATED', RuleCode::HARD_CAP_EXCEEDED->value, $tenant->sod_profile === 'LIGHT'];
        }

        if ($amount > $managerLimit) {
            return [
                2,
                'ESCALATED',
                RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                $tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin(),
            ];
        }

        if (! $hasIndependentBranchManager) {
            return [
                2,
                'ESCALATED',
                RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                $tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin(),
            ];
        }

        return [1, 'PENDING', null, false];
    }
}
