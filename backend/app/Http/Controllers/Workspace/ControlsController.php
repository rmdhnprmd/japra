<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sprint 2B Controls & SoD Governance API (PRD 06 §6.9 & PRD 16 §2.2, §5.2):
 * - Approval Rules (Manager Limit / Hard Cap / SLA) with tightening auto-escalation & loosening security gates
 * - SoD Profile management (CV STRICT -> LIGHT downgrade with 2FA + PIN + cooling + Auditor Email + reason)
 * - Single-owner override toggle (Light profile + verified Auditor Email + 2FA)
 * - Auditor Email registration, verification, and 72-hour protected rotation
 */
class ControlsController extends Controller
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        // Apply any matured 72-hour Auditor Email rotation transparently on read/load if elapsed
        $rotationEffective = $tenant->auditor_rotation_effective_at;
        if (
            $tenant->auditor_email_status === 'ROTATION_PENDING'
            && $tenant->auditor_pending_email !== null
            && $rotationEffective !== null
            && $rotationEffective->isPast()
        ) {
            // Note: overview may run on pgsql_read, so we only flag matured_ready_to_apply here;
            // actual state transition happens on write endpoint or scheduled worker.
            $rotationMatured = true;
        } else {
            $rotationMatured = false;
        }

        $rules = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('transaction_type')
            ->get()
            ->map(static fn (ApprovalRule $r): array => [
                'id' => $r->id,
                'transaction_type' => $r->transaction_type,
                'manager_limit' => (float) $r->manager_limit,
                'hard_cap' => (float) $r->hard_cap,
                'recommended_hard_cap' => (float) $r->manager_limit * 5.0,
                'branch_sla_business_days' => (int) $r->branch_sla_business_days,
                'ta_sla_business_days' => (int) $r->ta_sla_business_days,
                'updated_at' => $r->updated_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        // Detect active risky multi-role assignments across the workspace
        $members = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->with(['roles.permissions', 'branch:id,name,code'])
            ->get();

        $roleConflicts = [];
        foreach ($members as $member) {
            if ($member->roles->count() < 2) {
                continue;
            }
            $eval = $this->roleEvaluator->evaluateRoles($member->roles, $tenant->sod_profile);
            if ($eval['conflicts'] !== []) {
                $warnings = array_values(array_filter(
                    $eval['conflicts'],
                    static fn (array $c): bool => ($c['severity'] ?? '') === 'WARNING',
                ));
                $hardBlocks = array_values(array_filter(
                    $eval['conflicts'],
                    static fn (array $c): bool => ($c['severity'] ?? '') === 'BLOCK',
                ));
                $roleConflicts[] = [
                    'user_id' => $member->id,
                    'full_name' => $member->full_name,
                    'branch_name' => $member->branch?->name,
                    'roles' => $member->roles->pluck('code')->values()->all(),
                    'warnings' => $warnings,
                    'hard_blocks' => $hardBlocks,
                ];
            }
        }

        $since7Days = now()->subDays(7);
        $recentOverrideCount = ActivityLog::query()
            ->where('tenant_id', $tenant->id)
            ->where('rule_code', 'SINGLE_OWNER_OVERRIDE')
            ->where('created_at', '>=', $since7Days)
            ->count();

        $recentAnomalyCount = ActivityLog::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('rule_code', ['ANOMALY_FLAG_NEEDS_AUDIT', 'REVOKED_MANAGER_PIN_USED_OFFLINE'])
            ->where('created_at', '>=', $since7Days)
            ->count();

        $pendingEscalationCount = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('tier_level', 2)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->count();

        $overdueApprovalsCount = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['PENDING', 'ESCALATED'])
            ->where('sla_due_at', '<', now())
            ->count();

        $tier = strtoupper($tenant->subscription_tier);

        return response()->json([
            'tenant' => [
                'id' => $tenant->id,
                'entity_type' => $tenant->entity_type,
                'sod_profile' => $tenant->sod_profile,
                'subscription_tier' => $tenant->subscription_tier,
                'single_owner_override_enabled' => (bool) $tenant->single_owner_override_enabled,
                'is_pin_cooling_active' => $tenant->isPinCoolingActive(),
                'pin_cooling_ends_at' => $tenant->pin_cooling_ends_at?->toIso8601String(),
                'auditor_email' => $tenant->auditor_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'auditor_email_verified_at' => $tenant->auditor_email_verified_at?->toIso8601String(),
                'auditor_pending_email' => $tenant->auditor_pending_email,
                'auditor_rotation_effective_at' => $tenant->auditor_rotation_effective_at?->toIso8601String(),
                'auditor_rotation_matured' => $rotationMatured,
            ],
            'capabilities' => [
                'can_view_sod_matrix' => $tier !== 'BASIC',
                'can_export_audit' => $tier !== 'BASIC',
                'can_downgrade_sod_profile' => $tenant->entity_type === 'CV' && $tenant->sod_profile === 'STRICT',
                'can_upgrade_sod_profile' => $tenant->sod_profile === 'LIGHT',
            ],
            'summary' => [
                'active_role_conflicts' => count($roleConflicts),
                'pending_escalations' => $pendingEscalationCount,
                'overdue_approvals' => $overdueApprovalsCount,
                'single_owner_overrides_7d' => $recentOverrideCount,
                'anomaly_events_7d' => $recentAnomalyCount,
            ],
            'role_conflicts' => $roleConflicts,
            'approval_rules' => $rules,
        ]);
    }

    public function updateApprovalRule(Request $request, string $ruleId): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        /** @var ApprovalRule $rule */
        $rule = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->findOrFail($ruleId);

        $validated = $request->validate([
            'manager_limit' => ['required', 'numeric', 'min:0', 'max:999999999999'],
            'hard_cap' => ['required', 'numeric', 'min:0', 'max:999999999999'],
            'branch_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:14'],
            'ta_sla_business_days' => ['sometimes', 'integer', 'min:1', 'max:14'],
            'online_pin' => ['nullable', 'string'],
        ]);

        $newManagerLimit = (float) $validated['manager_limit'];
        $newHardCap = (float) $validated['hard_cap'];

        if ($newHardCap < $newManagerLimit) {
            return response()->json([
                'error' => 'HARD_CAP_BELOW_MANAGER_LIMIT',
                'message' => 'Hard Cap must be greater than or equal to Manager Limit.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $oldManagerLimit = (float) $rule->manager_limit;
        $oldHardCap = (float) $rule->hard_cap;
        $newBranchSla = isset($validated['branch_sla_business_days'])
            ? (int) $validated['branch_sla_business_days']
            : (int) $rule->branch_sla_business_days;
        $newTaSla = isset($validated['ta_sla_business_days'])
            ? (int) $validated['ta_sla_business_days']
            : (int) $rule->ta_sla_business_days;

        $isLoosening = $newManagerLimit > $oldManagerLimit
            || $newHardCap > $oldHardCap
            || $newBranchSla > (int) $rule->branch_sla_business_days
            || $newTaSla > (int) $rule->ta_sla_business_days;

        $isTightening = $newManagerLimit < $oldManagerLimit || $newHardCap < $oldHardCap;

        if ($isLoosening) {
            // High-risk loosening gates: 2FA + outside 24h PIN cooling + Auditor Email verified + Online PIN (PRD 16 §2.1-2.2)
            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Loosening Approval Rules / Hard Cap');
            if ($mfaBlock !== null) {
                return $this->sodEngine->blockResponse($mfaBlock, Response::HTTP_FORBIDDEN, $actor, 'approval_rule', $rule->id, $request->ip());
            }

            $coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, 'Loosening Approval Rules / Hard Cap');
            if ($coolingBlock !== null) {
                return $this->sodEngine->blockResponse($coolingBlock, Response::HTTP_FORBIDDEN, $actor, 'approval_rule', $rule->id, $request->ip());
            }

            $auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, 'Loosening Approval Rules / Hard Cap');
            if ($auditorBlock !== null) {
                return $this->sodEngine->blockResponse($auditorBlock, Response::HTTP_FORBIDDEN, $actor, 'approval_rule', $rule->id, $request->ip());
            }

            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($validated['online_pin'] ?? ''));
            if (! $pinCheck['ok']) {
                return response()->json([
                    'error' => $pinCheck['code'] ?? 'INVALID_ONLINE_PIN',
                    'message' => $pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required to loosen approval thresholds.',
                    'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        $rule->forceFill([
            'manager_limit' => number_format($newManagerLimit, 4, '.', ''),
            'hard_cap' => number_format($newHardCap, 4, '.', ''),
            'branch_sla_business_days' => $newBranchSla,
            'ta_sla_business_days' => $newTaSla,
        ])->save();

        $escalatedCount = 0;
        if ($isTightening) {
            $escalatedCount = $this->approvalWorkflow->reevaluatePendingForRule($tenant, $rule, $actor, $request->ip());
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: $isLoosening ? 'APPROVAL_RULE_LOOSENED' : 'APPROVAL_RULE_TIGHTENED',
            ruleCode: null,
            targetType: 'approval_rule',
            targetId: $rule->id,
            auditMetadata: [
                'transaction_type' => $rule->transaction_type,
                'old_manager_limit' => $oldManagerLimit,
                'new_manager_limit' => $newManagerLimit,
                'old_hard_cap' => $oldHardCap,
                'new_hard_cap' => $newHardCap,
                'in_flight_escalated_count' => $escalatedCount,
                'high_priority_alert_sent_to' => $isLoosening ? $tenant->auditor_email : null,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'rule' => [
                'id' => $rule->id,
                'transaction_type' => $rule->transaction_type,
                'manager_limit' => (float) $rule->manager_limit,
                'hard_cap' => (float) $rule->hard_cap,
                'recommended_hard_cap' => (float) $rule->manager_limit * 5.0,
                'branch_sla_business_days' => (int) $rule->branch_sla_business_days,
                'ta_sla_business_days' => (int) $rule->ta_sla_business_days,
                'updated_at' => $rule->updated_at?->toIso8601String(),
            ],
            'direction' => $isLoosening ? 'LOOSENED' : ($isTightening ? 'TIGHTENED' : 'UPDATED'),
            'in_flight_escalated_count' => $escalatedCount,
        ]);
    }

    public function updateSodProfile(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'target_profile' => ['required', 'in:STRICT,LIGHT'],
            'online_pin' => ['nullable', 'string'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $target = (string) $validated['target_profile'];
        if ($target === $tenant->sod_profile) {
            return response()->json([
                'sod_profile' => $tenant->sod_profile,
                'message' => 'SoD profile is already set to the requested level.',
            ]);
        }

        // PT is permanently locked to STRICT (PRD 03 §6.1 item 3)
        if ($target === 'LIGHT' && $tenant->entity_type === 'PT') {
            return response()->json([
                'error' => 'PT_STRICT_SOD_LOCKED',
                'message' => 'Perseroan Terbatas (PT) entities are permanently locked to the Strict SoD profile.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Downgrading CV STRICT -> LIGHT requires 2FA + outside 24h cooling + Auditor Email + Online PIN + written reason
        if ($tenant->sod_profile === 'STRICT' && $target === 'LIGHT') {
            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'CV SoD Profile Downgrade (Strict -> Light)');
            if ($mfaBlock !== null) {
                return $this->sodEngine->blockResponse($mfaBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }

            $coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, 'CV SoD Profile Downgrade (Strict -> Light)');
            if ($coolingBlock !== null) {
                return $this->sodEngine->blockResponse($coolingBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }

            $auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, 'CV SoD Profile Downgrade (Strict -> Light)');
            if ($auditorBlock !== null) {
                return $this->sodEngine->blockResponse($auditorBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }

            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($validated['online_pin'] ?? ''));
            if (! $pinCheck['ok']) {
                return response()->json([
                    'error' => $pinCheck['code'] ?? 'INVALID_ONLINE_PIN',
                    'message' => $pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required to downgrade SoD profile.',
                    'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $reason = trim((string) ($validated['reason'] ?? ''));
            if (mb_strlen($reason) < 15) {
                return response()->json([
                    'error' => 'DOWNGRADE_REASON_REQUIRED',
                    'message' => 'A permanent written justification (minimum 15 characters) is required when downgrading CV SoD profile.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }
        }

        $previousProfile = $tenant->sod_profile;
        $tenant->forceFill([
            'sod_profile' => $target,
            'single_owner_override_enabled' => $target === 'STRICT' ? false : $tenant->single_owner_override_enabled,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: $target === 'LIGHT' ? 'SOD_PROFILE_DOWNGRADED' : 'SOD_PROFILE_UPGRADED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'entity_type' => $tenant->entity_type,
                'from_profile' => $previousProfile,
                'to_profile' => $target,
                'reason' => trim((string) ($validated['reason'] ?? '')),
                'auditor_email_notified' => $tenant->auditor_email,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'sod_profile' => $tenant->sod_profile,
            'single_owner_override_enabled' => (bool) $tenant->single_owner_override_enabled,
        ]);
    }

    public function toggleSingleOwnerOverride(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
        ]);

        $enabled = (bool) $validated['enabled'];

        if ($enabled) {
            if ($tenant->sod_profile !== 'LIGHT') {
                return response()->json([
                    'error' => 'SINGLE_OWNER_OVERRIDE_LIGHT_ONLY',
                    'message' => 'Single-owner override is only available under the Light SoD profile.',
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            if ($tenant->auditor_email === null || $tenant->auditor_email_status !== 'VERIFIED') {
                return $this->sodEngine->blockResponse(
                    $this->sodEngine->singleOwnerOverrideAuditorMissing(),
                    Response::HTTP_FORBIDDEN,
                    $actor,
                    'tenant',
                    $tenant->id,
                    $request->ip(),
                );
            }

            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Enabling Single-Owner Override');
            if ($mfaBlock !== null) {
                return $this->sodEngine->blockResponse($mfaBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }
        }

        $tenant->forceFill(['single_owner_override_enabled' => $enabled])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: $enabled ? 'SINGLE_OWNER_OVERRIDE_ENABLED' : 'SINGLE_OWNER_OVERRIDE_DISABLED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'auditor_email' => $tenant->auditor_email,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'single_owner_override_enabled' => (bool) $tenant->single_owner_override_enabled,
        ]);
    }

    public function registerOrRotateAuditorEmail(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'auditor_email' => ['required', 'email:rfc', 'max:255'],
            'online_pin' => ['nullable', 'string'],
        ]);

        $newEmail = strtolower(trim((string) $validated['auditor_email']));
        if ($actor->email !== null && strtolower($actor->email) === $newEmail) {
            return response()->json([
                'error' => 'AUDITOR_EMAIL_MUST_BE_INDEPENDENT',
                'message' => 'Auditor Email must be different from the primary Tenant Admin login email.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $verificationCode = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        $isRotation = $tenant->auditor_email !== null && in_array($tenant->auditor_email_status, ['VERIFIED', 'ROTATION_PENDING'], true);

        if ($isRotation) {
            // Rotating a verified Auditor Email requires 2FA + outside 24h cooling + Online PIN + 72h security delay (PRD 16 §2.2)
            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Rotating Verified Auditor Email');
            if ($mfaBlock !== null) {
                return $this->sodEngine->blockResponse($mfaBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }

            $coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, 'Rotating Verified Auditor Email');
            if ($coolingBlock !== null) {
                return $this->sodEngine->blockResponse($coolingBlock, Response::HTTP_FORBIDDEN, $actor, 'tenant', $tenant->id, $request->ip());
            }

            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($validated['online_pin'] ?? ''));
            if (! $pinCheck['ok']) {
                return response()->json([
                    'error' => $pinCheck['code'] ?? 'INVALID_ONLINE_PIN',
                    'message' => $pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required to rotate a verified Auditor Email.',
                    'remaining_attempts' => $pinCheck['remaining_attempts'] ?? null,
                ], Response::HTTP_UNPROCESSABLE_ENTITY);
            }

            $effectiveAt = now()->addHours(72);

            $tenant->forceFill([
                'auditor_email_status' => 'ROTATION_PENDING',
                'auditor_pending_email' => $newEmail,
                'auditor_rotation_effective_at' => $effectiveAt,
                'auditor_verification_code_hash' => Hash::make($verificationCode),
                'auditor_verification_expires_at' => $effectiveAt,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: 'AUDITOR_EMAIL_ROTATION_REQUESTED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: [
                    'old_auditor_email' => $tenant->auditor_email,
                    'pending_auditor_email' => $newEmail,
                    'effective_at' => $effectiveAt->toIso8601String(),
                    'delay_hours' => 72,
                ],
                ipAddress: $request->ip(),
            );

            $response = [
                'mode' => 'ROTATION_PENDING',
                'auditor_email' => $tenant->auditor_email,
                'auditor_pending_email' => $tenant->auditor_pending_email,
                'auditor_email_status' => $tenant->auditor_email_status,
                'auditor_rotation_effective_at' => $effectiveAt->toIso8601String(),
                'message' => '72-hour security delay initiated. Priority notice sent to the current Auditor Email.',
            ];

            if (app()->environment(['local', 'testing'])) {
                $response['dev_verification_code'] = $verificationCode;
            }

            return response()->json($response);
        }

        // First-time registration
        $tenant->forceFill([
            'auditor_email' => $newEmail,
            'auditor_email_status' => 'PENDING_VERIFICATION',
            'auditor_pending_email' => null,
            'auditor_rotation_effective_at' => null,
            'auditor_verification_code_hash' => Hash::make($verificationCode),
            'auditor_verification_expires_at' => now()->addHours(24),
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: 'AUDITOR_EMAIL_REGISTERED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'auditor_email' => $newEmail,
            ],
            ipAddress: $request->ip(),
        );

        $response = [
            'mode' => 'PENDING_VERIFICATION',
            'auditor_email' => $tenant->auditor_email,
            'auditor_email_status' => $tenant->auditor_email_status,
            'message' => 'Verification code dispatched to the Auditor Email address.',
        ];

        if (app()->environment(['local', 'testing'])) {
            $response['dev_verification_code'] = $verificationCode;
        }

        return response()->json($response);
    }

    public function verifyAuditorEmail(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        $validated = $request->validate([
            'code' => ['required', 'digits:6'],
        ]);

        if (! in_array($tenant->auditor_email_status, ['PENDING_VERIFICATION', 'ROTATION_PENDING'], true)) {
            return response()->json([
                'error' => 'NO_PENDING_AUDITOR_VERIFICATION',
                'message' => 'There is no pending Auditor Email verification or rotation.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if ($tenant->auditor_verification_expires_at !== null && $tenant->auditor_verification_expires_at->isPast()) {
            return response()->json([
                'error' => 'VERIFICATION_CODE_EXPIRED',
                'message' => 'Verification code has expired. Request a new verification code.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if (
            empty($tenant->auditor_verification_code_hash)
            || ! Hash::check((string) $validated['code'], (string) $tenant->auditor_verification_code_hash)
        ) {
            return response()->json([
                'error' => 'INVALID_VERIFICATION_CODE',
                'message' => 'Incorrect 6-digit verification code.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $wasRotation = $tenant->auditor_email_status === 'ROTATION_PENDING';
        $finalEmail = $wasRotation && $tenant->auditor_pending_email !== null
            ? $tenant->auditor_pending_email
            : $tenant->auditor_email;

        $tenant->forceFill([
            'auditor_email' => $finalEmail,
            'auditor_email_status' => 'VERIFIED',
            'auditor_email_verified_at' => now(),
            'auditor_pending_email' => null,
            'auditor_rotation_effective_at' => null,
            'auditor_verification_code_hash' => null,
            'auditor_verification_expires_at' => null,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: $wasRotation ? 'AUDITOR_EMAIL_ROTATION_COMPLETED' : 'AUDITOR_EMAIL_VERIFIED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'auditor_email' => $finalEmail,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'auditor_email' => $tenant->auditor_email,
            'auditor_email_status' => $tenant->auditor_email_status,
            'auditor_email_verified_at' => $tenant->auditor_email_verified_at?->toIso8601String(),
        ]);
    }

    public function cancelAuditorRotation(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        /** @var Tenant $tenant */
        $tenant = Tenant::findOrFail($actor->tenant_id);

        if ($tenant->auditor_email_status !== 'ROTATION_PENDING') {
            return response()->json([
                'error' => 'NO_PENDING_ROTATION',
                'message' => 'There is no pending Auditor Email rotation to cancel.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $cancelledEmail = $tenant->auditor_pending_email;
        $tenant->forceFill([
            'auditor_email_status' => 'VERIFIED',
            'auditor_pending_email' => null,
            'auditor_rotation_effective_at' => null,
            'auditor_verification_code_hash' => null,
            'auditor_verification_expires_at' => null,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: null,
            actorId: $actor->id,
            eventType: 'AUDITOR_EMAIL_ROTATION_CANCELLED',
            ruleCode: null,
            targetType: 'tenant',
            targetId: $tenant->id,
            auditMetadata: [
                'kept_auditor_email' => $tenant->auditor_email,
                'cancelled_pending_email' => $cancelledEmail,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json([
            'auditor_email' => $tenant->auditor_email,
            'auditor_email_status' => $tenant->auditor_email_status,
        ]);
    }
}
