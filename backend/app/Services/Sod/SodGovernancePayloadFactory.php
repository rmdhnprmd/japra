<?php

declare(strict_types=1);

namespace App\Services\Sod;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Enums\SecurityErrorCode;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds StructuredBlockPayload responses for subscription, security gate,
 * identity, and branch-context governance guards.
 */
final class SodGovernancePayloadFactory
{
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
}
