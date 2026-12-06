<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Data\StructuredBlockPayload;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Centralized SoD & Governance Rule Engine producing canonical 8-attribute StructuredBlockPayload
 * responses and persistent pgsql_audit entries (PRD 07 §6.11, PRD 10, Tech 02).
 */
final class SodRuleEngine
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SodGovernancePayloadFactory $governancePayloads,
        private readonly SodApprovalGuardEvaluator $approvalGuards,
    ) {}

    public function blockResponse(
        StructuredBlockPayload $payload,
        int $httpStatus = Response::HTTP_FORBIDDEN,
        ?User $actor = null,
        ?string $targetType = null,
        ?string $targetId = null,
        ?string $ipAddress = null,
    ): JsonResponse {
        if ($actor !== null) {
            $this->auditLogger->logTenantEvent(
                tenantId: $actor->tenant_id,
                branchId: $actor->branch_id,
                actorId: $actor->id,
                eventType: 'SOD_BLOCK',
                ruleCode: $payload->ruleCode->value,
                targetType: $targetType,
                targetId: $targetId,
                auditMetadata: $payload->auditMetadata ?? [],
                ipAddress: $ipAddress,
            );
        }

        return response()->json($payload->toArray(), $httpStatus);
    }

    public function moduleNotInPlan(string $featureName, string $currentTier, string $minimumTier = 'BUSINESS'): StructuredBlockPayload
    {
        return $this->governancePayloads->moduleNotInPlan($featureName, $currentTier, $minimumTier);
    }

    public function subscriptionReadOnly(User $user, Tenant $tenant): StructuredBlockPayload
    {
        return $this->governancePayloads->subscriptionReadOnly($user, $tenant);
    }

    public function subscriptionHardSuspended(Tenant $tenant): StructuredBlockPayload
    {
        return $this->governancePayloads->subscriptionHardSuspended($tenant);
    }

    public function strictTaCreateBlocked(Tenant $tenant, User $user): ?StructuredBlockPayload
    {
        return $this->approvalGuards->strictTaCreateBlocked($tenant, $user);
    }

    public function selfApprovalGuard(string $makerUserId, string $actorUserId, ?array $candidates = null): ?StructuredBlockPayload
    {
        return $this->approvalGuards->selfApprovalGuard($makerUserId, $actorUserId, $candidates);
    }

    public function deputyConflictGuard(
        DeputyAssignment $deputy,
        string $makerUserId,
        string $transactionBranchId,
        ?string $deputyHomeBranchId,
    ): ?StructuredBlockPayload {
        return $this->approvalGuards->deputyConflictGuard(
            $deputy,
            $makerUserId,
            $transactionBranchId,
            $deputyHomeBranchId,
        );
    }

    public function pinCoolingGuard(Tenant $tenant, string $actionName): ?StructuredBlockPayload
    {
        return $this->governancePayloads->pinCoolingGuard($tenant, $actionName);
    }

    public function mfaRequiredGuard(User $user, string $actionName): ?StructuredBlockPayload
    {
        return $this->governancePayloads->mfaRequiredGuard($user, $actionName);
    }

    public function auditorEmailGuard(Tenant $tenant, string $actionName): ?StructuredBlockPayload
    {
        return $this->governancePayloads->auditorEmailGuard($tenant, $actionName);
    }

    public function emailGloballyTaken(): StructuredBlockPayload
    {
        return $this->governancePayloads->emailGloballyTaken();
    }

    public function singleOwnerOverrideAuditorMissing(): StructuredBlockPayload
    {
        return $this->approvalGuards->singleOwnerOverrideAuditorMissing();
    }

    public function approvalStateConflict(string $currentStatus, string $decidedByName, ?string $decidedAt): StructuredBlockPayload
    {
        return $this->approvalGuards->approvalStateConflict($currentStatus, $decidedByName, $decidedAt);
    }

    public function branchContextMismatch(string $expectedBranchId, string $requestedBranchId): StructuredBlockPayload
    {
        return $this->governancePayloads->branchContextMismatch($expectedBranchId, $requestedBranchId);
    }

    public function hardCapExceeded(float $amount, float $hardCap): StructuredBlockPayload
    {
        return $this->approvalGuards->hardCapExceeded($amount, $hardCap);
    }
}
