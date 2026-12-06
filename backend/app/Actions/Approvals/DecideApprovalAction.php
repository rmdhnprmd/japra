<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalDecisionGuard;
use App\Services\Approvals\ApprovalDecisionRecorder;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;

/**
 * Orchestrates Approve / Reject / Request Changes with optimistic lock, SoD, Deputy COI,
 * in-flight rule re-evaluation, and Single-Owner Override enforcement.
 */
final class DecideApprovalAction
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly ApprovalDecisionGuard $guard,
        private readonly ApprovalDecisionRecorder $recorder,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem, escalated?: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        ApprovalWorkflowService $workflow,
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        string $decision,
        array $input,
        ?string $ipAddress = null,
        ?ApprovalRule $preloadedRule = null,
        bool $hasPreloadedRule = false,
    ): array {
        $actor->loadMissing('roles');
        $item->loadMissing(['branch', 'maker', 'decider']);

        // 1. Optimistic locking check (PRD 03 §6.3 item 4 -> 409 APPROVAL_STATE_CONFLICT)
        $expectedVersion = isset($input['version']) ? (int) $input['version'] : null;
        if ($conflict = $this->guard->checkVersionConflict($item, $expectedVersion)) {
            return $conflict;
        }
        $lockedExpectedVersion = $expectedVersion ?? (int) $item->version;

        // 2-5. Actor authority, branch scope, tier check, and Deputy COI/payroll guards
        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $workflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        if ($authorityError = $this->guard->validateAuthority($actor, $item, $isTa, $deputy, $isBm)) {
            return $authorityError;
        }

        // 6. Handle REJECT or REQUEST_CHANGES (permitted even under SUSPENDED_READ_ONLY for cleanup)
        if ($decision === 'REJECT' || $decision === 'REQUEST_CHANGES') {
            return $this->recorder->applyRejectOrRequestChanges(
                $tenant, $actor, $item, $decision, $input, $isTa, $deputy, $lockedExpectedVersion, $ipAddress
            );
        }

        // 7. APPROVE path: check Read-Only subscription block
        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->subscriptionReadOnly($actor, $tenant),
            ];
        }

        $rule = $hasPreloadedRule ? $preloadedRule : $workflow->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        $hardCap = $rule !== null ? (float) $rule->hard_cap : ApprovalWorkflowService::DEFAULT_HARD_CAP;
        $amount = (float) $item->amount;

        // 8. Anti-Self-Approval Guard (Light-profile Single-Owner Override and Solo-Admin Payroll paths)
        $selfCheck = $this->guard->validateSelfApproval($tenant, $actor, $item, $isTa, $amount, $hardCap, $input);
        if (! $selfCheck['ok']) {
            return $selfCheck;
        }
        $singleOwnerOverrideUsed = $selfCheck['single_owner_override'];

        // 9. In-Flight Rule Re-Evaluation for Level 1 Branch Manager (PRD 03 §6.3 item 6)
        if (! $isTa && (int) $item->tier_level === 1 && $amount > $managerLimit) {
            return $this->recorder->escalateInFlight(
                $tenant, $actor, $item, $rule, $amount, $managerLimit, $lockedExpectedVersion, $ipAddress
            );
        }

        // 9B. High-Risk Period Reopen Governance Gate
        if ($reopenError = $this->guard->validatePeriodReopenGate($tenant, $actor, $item, $isTa, $singleOwnerOverrideUsed, $input)) {
            return $reopenError;
        }

        // 10. Executive Emergency Settlement check for Deputy
        $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
        if ($settlementError = $this->guard->validateDeputySettlement($item, $deputy, $settlement)) {
            return $settlementError;
        }

        // 11. Finalize Approval
        return $this->recorder->finalizeApproval(
            tenant: $tenant,
            actor: $actor,
            item: $item,
            input: $input,
            isTa: $isTa,
            deputy: $deputy,
            amount: $amount,
            singleOwnerOverrideUsed: $singleOwnerOverrideUsed,
            settlement: $settlement,
            expectedVersion: $lockedExpectedVersion,
            ipAddress: $ipAddress,
        );
    }
}
