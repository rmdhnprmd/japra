<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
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
        return new StructuredBlockPayload(
            ruleCode: RuleCode::MODULE_NOT_IN_PLAN,
            responseCategory: RuleCode::MODULE_NOT_IN_PLAN->category(),
            i18nKey: 'sod.error.module_not_in_plan',
            userMessage: "{$featureName} is not included in your current {$currentTier} plan. Upgrade to {$minimumTier} or higher to unlock it.",
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'feature' => $featureName,
                'current_tier' => $currentTier,
                'minimum_tier' => $minimumTier,
            ],
        );
    }

    public function subscriptionReadOnly(User $user, Tenant $tenant): StructuredBlockPayload
    {
        $code = $user->isTenantAdmin()
            ? RuleCode::SUBSCRIPTION_READ_ONLY_TA
            : RuleCode::SUBSCRIPTION_READ_ONLY_BRANCH;

        return new StructuredBlockPayload(
            ruleCode: $code,
            responseCategory: $code->category(),
            i18nKey: $user->isTenantAdmin()
                ? 'sod.error.subscription_read_only_ta'
                : 'sod.error.subscription_read_only_branch',
            userMessage: $user->isTenantAdmin()
                ? 'Subscription is suspended (Read-Only). Historical data and exports remain available, while mutations and approvals are disabled.'
                : 'Workspace subscription is currently in Read-Only mode. Contact your Tenant Admin to restore access.',
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'tenant_status' => $tenant->status,
                'subscription_tier' => $tenant->subscription_tier,
            ],
        );
    }

    public function subscriptionHardSuspended(Tenant $tenant): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: RuleCode::SUBSCRIPTION_HARD_SUSPENDED,
            responseCategory: RuleCode::SUBSCRIPTION_HARD_SUSPENDED->category(),
            i18nKey: 'sod.error.subscription_hard_suspended',
            userMessage: 'Account is hard-suspended. Only Billing, Units/Branches archive, Data Export, and Account Security remain accessible for Tenant Admins.',
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'tenant_status' => $tenant->status,
            ],
        );
    }

    public function strictTaCreateBlocked(Tenant $tenant, User $user): ?StructuredBlockPayload
    {
        if (! $user->isTenantAdmin()) {
            return null;
        }

        if ($tenant->sod_profile !== 'STRICT') {
            return null;
        }

        if ($tenant->status === 'TRIAL') {
            return null;
        }

        return new StructuredBlockPayload(
            ruleCode: RuleCode::STRICT_TA_CREATE_BLOCKED,
            responseCategory: RuleCode::STRICT_TA_CREATE_BLOCKED->category(),
            i18nKey: 'sod.strict.ta_create_blocked',
            userMessage: 'Tenant Admin cannot create branch transactions in Strict SoD profile. Assign branch operational staff or a Branch Manager to initiate transactions.',
            nextStepActor: 'BRANCH_MANAGER',
            auditMetadata: [
                'sod_profile' => $tenant->sod_profile,
                'tenant_status' => $tenant->status,
            ],
        );
    }

    public function selfApprovalGuard(string $makerUserId, string $actorUserId, ?array $candidates = null): ?StructuredBlockPayload
    {
        if ($makerUserId !== $actorUserId) {
            return null;
        }

        return new StructuredBlockPayload(
            ruleCode: RuleCode::SOD_SELF_APPROVAL,
            responseCategory: RuleCode::SOD_SELF_APPROVAL->category(),
            i18nKey: 'sod.error.self_approval',
            userMessage: 'You created this transaction and cannot approve, verify, receive, or pay it yourself.',
            nextStepActor: 'INDEPENDENT_CHECKER',
            nextStepActorCandidates: $candidates,
            auditMetadata: [
                'maker_user_id' => $makerUserId,
                'actor_user_id' => $actorUserId,
            ],
        );
    }

    public function deputyConflictGuard(
        DeputyAssignment $deputy,
        string $makerUserId,
        string $transactionBranchId,
        ?string $deputyHomeBranchId,
    ): ?StructuredBlockPayload {
        if ($deputy->deputy_user_id === $makerUserId || ($deputyHomeBranchId !== null && $deputyHomeBranchId === $transactionBranchId)) {
            return new StructuredBlockPayload(
                ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                i18nKey: 'sod.error.deputy_conflict',
                userMessage: 'Deputy Approver cannot decide on transactions they created or transactions originating from their own home branch.',
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'deputy_assignment_id' => $deputy->id,
                    'deputy_home_branch_id' => $deputyHomeBranchId,
                    'transaction_branch_id' => $transactionBranchId,
                ],
            );
        }

        return null;
    }

    public function pinCoolingGuard(Tenant $tenant, string $actionName): ?StructuredBlockPayload
    {
        if (! $tenant->isPinCoolingActive()) {
            return null;
        }

        return new StructuredBlockPayload(
            ruleCode: SecurityErrorCode::PIN_RESET_COOLING_PERIOD_ACTIVE,
            responseCategory: 'BLOCK',
            i18nKey: 'security.error.pin_cooling_active',
            userMessage: "High-risk action ({$actionName}) is temporarily blocked during the 24-hour PIN reset cooling period.",
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'action' => $actionName,
                'pin_cooling_ends_at' => $tenant->pin_cooling_ends_at?->toIso8601String(),
            ],
        );
    }

    public function mfaRequiredGuard(User $user, string $actionName): ?StructuredBlockPayload
    {
        if ($user->is_mfa_enabled) {
            return null;
        }

        return new StructuredBlockPayload(
            ruleCode: SecurityErrorCode::MFA_SETUP_REQUIRED,
            responseCategory: 'BLOCK',
            i18nKey: 'security.error.mfa_setup_required',
            userMessage: "Two-Factor Authentication (2FA/MFA) must be enabled before executing {$actionName}.",
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'action' => $actionName,
            ],
        );
    }

    public function auditorEmailGuard(Tenant $tenant, string $actionName): ?StructuredBlockPayload
    {
        if ($tenant->auditor_email === null || $tenant->auditor_email === '') {
            return new StructuredBlockPayload(
                ruleCode: RuleCode::AUDITOR_EMAIL_REQUIRED,
                responseCategory: RuleCode::AUDITOR_EMAIL_REQUIRED->category(),
                i18nKey: 'sod.error.auditor_email_required',
                userMessage: "A verified Secondary Oversight / Auditor Email is required before executing {$actionName}.",
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'action' => $actionName,
                    'auditor_email_status' => $tenant->auditor_email_status,
                ],
            );
        }

        if ($tenant->auditor_email_status !== 'VERIFIED') {
            return new StructuredBlockPayload(
                ruleCode: SecurityErrorCode::AUDITOR_EMAIL_UNVERIFIED,
                responseCategory: 'BLOCK',
                i18nKey: 'security.error.auditor_email_unverified',
                userMessage: "Your Secondary Oversight / Auditor Email must be verified before executing {$actionName}.",
                nextStepActor: 'TENANT_ADMIN',
                auditMetadata: [
                    'action' => $actionName,
                    'auditor_email_status' => $tenant->auditor_email_status,
                ],
            );
        }

        return null;
    }

    public function emailGloballyTaken(): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: SecurityErrorCode::EMAIL_ALREADY_REGISTERED_GLOBALLY,
            responseCategory: 'BLOCK',
            i18nKey: 'auth.error.email_already_registered_globally',
            userMessage: 'This email address is already registered on JapraERP. Each active email can only belong to one workspace.',
            nextStepActor: 'NONE',
        );
    }

    public function singleOwnerOverrideAuditorMissing(): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: RuleCode::SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING,
            responseCategory: RuleCode::SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING->category(),
            i18nKey: 'sod.error.single_owner_override_auditor_missing',
            userMessage: 'Single-owner override requires a verified Secondary Oversight / Auditor Email first.',
            nextStepActor: 'TENANT_ADMIN',
        );
    }

    public function approvalStateConflict(string $currentStatus, string $decidedByName, ?string $decidedAt): StructuredBlockPayload
    {
        $timestamp = $decidedAt ?? now()->toIso8601String();

        return new StructuredBlockPayload(
            ruleCode: RuleCode::APPROVAL_STATE_CONFLICT,
            responseCategory: RuleCode::APPROVAL_STATE_CONFLICT->category(),
            i18nKey: 'approvals.error.state_conflict',
            userMessage: "Already {$currentStatus} by {$decidedByName} at {$timestamp}.",
            nextStepActor: 'NONE',
            auditMetadata: [
                'current_status' => $currentStatus,
                'decided_by' => $decidedByName,
                'decided_at' => $timestamp,
            ],
        );
    }

    public function branchContextMismatch(string $expectedBranchId, string $requestedBranchId): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: SecurityErrorCode::BRANCH_CONTEXT_MISMATCH,
            responseCategory: 'BLOCK',
            i18nKey: 'security.error.branch_context_mismatch',
            userMessage: 'You do not have access to data outside your assigned branch.',
            nextStepActor: 'NONE',
            auditMetadata: [
                'expected_branch_id' => $expectedBranchId,
                'requested_branch_id' => $requestedBranchId,
            ],
        );
    }

    public function hardCapExceeded(float $amount, float $hardCap): StructuredBlockPayload
    {
        return new StructuredBlockPayload(
            ruleCode: RuleCode::HARD_CAP_EXCEEDED,
            responseCategory: RuleCode::HARD_CAP_EXCEEDED->category(),
            i18nKey: 'sod.error.hard_cap_exceeded',
            userMessage: sprintf(
                'Transaction amount (Rp %s) exceeds the workspace Hard Cap (Rp %s). Increase Hard Cap in Controls & SoD or assign a Co-Admin.',
                number_format($amount, 0, ',', '.'),
                number_format($hardCap, 0, ',', '.'),
            ),
            nextStepActor: 'TENANT_ADMIN',
            auditMetadata: [
                'amount' => $amount,
                'hard_cap' => $hardCap,
            ],
        );
    }
}

