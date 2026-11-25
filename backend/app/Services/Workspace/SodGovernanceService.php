<?php

declare(strict_types=1);

namespace App\Services\Workspace;

use App\Http\Resources\Workspace\ApprovalRuleResource;
use App\Models\ActivityLog;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\HighRiskActionGate;
use App\Services\Sod\RoleCombinationEvaluator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages Controls & SoD Governance workflows: overview assembly, approval rules tightening/loosening,
 * CV SoD profile switching, and Single-Owner Override toggling (PRD 06 §6.9 & PRD 16 §2.2, §5.2).
 */
final class SodGovernanceService
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
        private readonly HighRiskActionGate $highRiskGate,
        private readonly RoleCombinationEvaluator $roleEvaluator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly AuditorEmailService $auditorEmailService,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function buildOverview(Tenant $tenant, Request $request): array
    {
        $rotationMatured = $this->auditorEmailService->isRotationMatured($tenant);

        $rules = ApprovalRule::query()
            ->where('tenant_id', $tenant->id)
            ->orderBy('transaction_type')
            ->get()
            ->map(static fn (ApprovalRule $r): array => (new ApprovalRuleResource($r))->resolve($request))
            ->values()
            ->all();

        $roleConflicts = array_map(
            static fn (array $entry): array => [
                'user_id' => $entry['user_id'],
                'full_name' => $entry['full_name'],
                'branch_name' => $entry['branch_name'],
                'roles' => $entry['roles'],
                'warnings' => $entry['warnings'],
                'hard_blocks' => $entry['hard_blocks'],
            ],
            $this->roleEvaluator->scanWorkspaceConflicts($tenant),
        );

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

        return [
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
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status?: int, body?: array<string, mixed>, response?: JsonResponse}
     */
    public function updateApprovalRule(
        Tenant $tenant,
        User $actor,
        ApprovalRule $rule,
        array $validated,
        Request $request,
    ): array {
        $newManagerLimit = (float) $validated['manager_limit'];
        $newHardCap = (float) $validated['hard_cap'];

        if ($newHardCap < $newManagerLimit) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'HARD_CAP_BELOW_MANAGER_LIMIT',
                    'message' => 'Hard Cap must be greater than or equal to Manager Limit.',
                ],
            ];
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
        $ipAddress = $request->ip();

        if ($isLoosening) {
            $blocked = $this->highRiskGate->verify(
                tenant: $tenant,
                actor: $actor,
                actionName: 'Loosening Approval Rules / Hard Cap',
                onlinePin: (string) ($validated['online_pin'] ?? ''),
                targetType: 'approval_rule',
                targetId: $rule->id,
                ipAddress: $ipAddress,
                pinFallbackMessage: 'Valid Tenant Admin Online PIN is required to loosen approval thresholds.',
            );
            if ($blocked !== null) {
                return ['ok' => false, 'response' => $blocked];
            }
        }

        $escalatedCount = 0;

        DB::transaction(function () use (
            $tenant,
            $actor,
            $rule,
            $oldManagerLimit,
            $newManagerLimit,
            $oldHardCap,
            $newHardCap,
            $newBranchSla,
            $newTaSla,
            $isLoosening,
            $isTightening,
            $ipAddress,
            &$escalatedCount,
        ): void {
            $rule->forceFill([
                'manager_limit' => number_format($newManagerLimit, 4, '.', ''),
                'hard_cap' => number_format($newHardCap, 4, '.', ''),
                'branch_sla_business_days' => $newBranchSla,
                'ta_sla_business_days' => $newTaSla,
            ])->save();

            if ($isTightening) {
                $escalatedCount = $this->approvalWorkflow->reevaluatePendingForRule($tenant, $rule, $actor, $ipAddress);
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
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'rule' => (new ApprovalRuleResource($rule))->resolve($request),
                'direction' => $isLoosening ? 'LOOSENED' : ($isTightening ? 'TIGHTENED' : 'UPDATED'),
                'in_flight_escalated_count' => $escalatedCount,
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status?: int, body?: array<string, mixed>, response?: JsonResponse}
     */
    public function updateSodProfile(Tenant $tenant, User $actor, array $validated, ?string $ipAddress = null): array
    {
        $target = (string) $validated['target_profile'];
        if ($target === $tenant->sod_profile) {
            return [
                'ok' => true,
                'body' => [
                    'sod_profile' => $tenant->sod_profile,
                    'message' => 'SoD profile is already set to the requested level.',
                ],
            ];
        }

        // PT is permanently locked to STRICT (PRD 03 §6.1 item 3)
        if ($target === 'LIGHT' && $tenant->entity_type === 'PT') {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'PT_STRICT_SOD_LOCKED',
                    'message' => 'Perseroan Terbatas (PT) entities are permanently locked to the Strict SoD profile.',
                ],
            ];
        }

        if ($tenant->sod_profile === 'STRICT' && $target === 'LIGHT') {
            $blocked = $this->highRiskGate->verify(
                tenant: $tenant,
                actor: $actor,
                actionName: 'CV SoD Profile Downgrade (Strict -> Light)',
                onlinePin: (string) ($validated['online_pin'] ?? ''),
                targetType: 'tenant',
                targetId: $tenant->id,
                ipAddress: $ipAddress,
                pinFallbackMessage: 'Valid Tenant Admin Online PIN is required to downgrade SoD profile.',
            );
            if ($blocked !== null) {
                return ['ok' => false, 'response' => $blocked];
            }

            $reason = trim((string) ($validated['reason'] ?? ''));
            if (mb_strlen($reason) < 15) {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'error' => 'DOWNGRADE_REASON_REQUIRED',
                        'message' => 'A permanent written justification (minimum 15 characters) is required when downgrading CV SoD profile.',
                    ],
                ];
            }
        }

        $previousProfile = $tenant->sod_profile;

        DB::transaction(function () use ($tenant, $actor, $target, $previousProfile, $validated, $ipAddress): void {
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
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'sod_profile' => $tenant->sod_profile,
                'single_owner_override_enabled' => (bool) $tenant->single_owner_override_enabled,
            ],
        ];
    }

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, http_status?: int, body?: array<string, mixed>, response?: JsonResponse}
     */
    public function toggleSingleOwnerOverride(Tenant $tenant, User $actor, bool $enabled, ?string $ipAddress = null): array
    {
        if ($enabled) {
            if ($tenant->sod_profile !== 'LIGHT') {
                return [
                    'ok' => false,
                    'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'body' => [
                        'error' => 'SINGLE_OWNER_OVERRIDE_LIGHT_ONLY',
                        'message' => 'Single-owner override is only available under the Light SoD profile.',
                    ],
                ];
            }

            if ($tenant->auditor_email === null || $tenant->auditor_email_status !== 'VERIFIED') {
                return [
                    'ok' => false,
                    'response' => $this->sodEngine->blockResponse(
                        $this->sodEngine->singleOwnerOverrideAuditorMissing(),
                        Response::HTTP_FORBIDDEN,
                        $actor,
                        'tenant',
                        $tenant->id,
                        $ipAddress,
                    ),
                ];
            }

            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Enabling Single-Owner Override');
            if ($mfaBlock !== null) {
                return [
                    'ok' => false,
                    'response' => $this->sodEngine->blockResponse(
                        $mfaBlock,
                        Response::HTTP_FORBIDDEN,
                        $actor,
                        'tenant',
                        $tenant->id,
                        $ipAddress,
                    ),
                ];
            }
        }

        DB::transaction(function () use ($tenant, $actor, $enabled, $ipAddress): void {
            $tenant->forceFill(['single_owner_override_enabled' => $enabled])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: null,
                actorId: $actor->id,
                eventType: $enabled ? 'SINGLE_OWNER_OVERRIDE_ENABLED' : 'SINGLE_OWNER_OVERRIDE_DISABLED',
                ruleCode: null,
                targetType: 'tenant',
                targetId: $tenant->id,
                auditMetadata: ['auditor_email' => $tenant->auditor_email],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'body' => [
                'single_owner_override_enabled' => (bool) $tenant->single_owner_override_enabled,
            ],
        ];
    }
}

