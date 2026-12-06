<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;

/**
 * Evaluates Segregation of Duties (SoD) maker-checker, deputy conflict,
 * single-owner override, approval state conflict, and hard-cap guard rules.
 */
final class SodApprovalGuardEvaluator
{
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
