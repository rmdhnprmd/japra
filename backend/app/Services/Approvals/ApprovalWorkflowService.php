<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Deterministic multi-tier Approval & SoD Workflow Engine (PRD 03 §6.3, PRD 06 §6.9, PRD 16 §4.1, PRD 17 §5).
 */
final class ApprovalWorkflowService
{
    public const DEFAULT_MANAGER_LIMIT = 10000000.0;

    public const DEFAULT_HARD_CAP = 50000000.0;

    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SodRuleEngine $sodEngine,
        private readonly PinSecurityService $pinSecurity,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    public function resolveRule(string $tenantId, string $transactionType): ?ApprovalRule
    {
        $exact = ApprovalRule::query()
            ->where('tenant_id', $tenantId)
            ->where('transaction_type', strtoupper($transactionType))
            ->first();

        if ($exact instanceof ApprovalRule) {
            return $exact;
        }

        return ApprovalRule::query()
            ->where('tenant_id', $tenantId)
            ->orderBy('transaction_type')
            ->first();
    }

    public function activeDeputyFor(User $user): ?DeputyAssignment
    {
        $now = now();

        return DeputyAssignment::query()
            ->where('tenant_id', $user->tenant_id)
            ->where('deputy_user_id', $user->id)
            ->whereIn('status', ['ACTIVE', 'SCHEDULED'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now)
            ->orderByDesc('ends_at')
            ->first();
    }

    /**
     * Submits a new operational document into the Approval Inbox, applying initial SoD & Tier routing.
     *
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function submit(Tenant $tenant, User $maker, Branch $branch, array $input, ?string $ipAddress = null): array
    {
        $maker->loadMissing('roles');

        // 1. Strict TA cannot initiate branch transactions outside Trial sandbox (PRD 06 §6.9)
        $strictBlock = $this->sodEngine->strictTaCreateBlocked($tenant, $maker);
        if ($strictBlock !== null) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $strictBlock];
        }

        // 2. Branch-scoped makers can only submit for their own branch
        if (! $maker->isTenantAdmin() && $maker->branch_id !== null && $maker->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($maker->branch_id, $branch->id),
            ];
        }

        $subjectType = strtoupper((string) $input['subject_type']);
        $amount = (float) ($input['amount'] ?? 0);
        $isPayrollFinal = (bool) ($input['is_payroll_final'] ?? ($subjectType === 'PAYROLL_FINAL'));
        $payrollSubBatch = isset($input['payroll_sub_batch']) && $input['payroll_sub_batch'] !== ''
            ? strtoupper((string) $input['payroll_sub_batch'])
            : ($isPayrollFinal ? 'REGULAR' : null);
        $isPeriodReopen = (bool) ($input['is_period_reopen'] ?? ($subjectType === 'PERIOD_REOPEN'));
        $hasAnomalyFlag = (bool) ($input['has_anomaly_flag'] ?? false);

        $rule = $this->resolveRule($tenant->id, $subjectType);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : self::DEFAULT_MANAGER_LIMIT;
        $hardCap = $rule !== null ? (float) $rule->hard_cap : self::DEFAULT_HARD_CAP;
        $branchSlaDays = $rule !== null ? (int) $rule->branch_sla_business_days : 1;
        $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;

        // 3. Determine Tier 1 (Branch Manager) vs Tier 2 (Tenant Admin escalation)
        $tierLevel = 1;
        $status = 'PENDING';
        $ruleCode = null;
        $requiresSingleOwnerOverride = false;

        $hasIndependentBranchManager = $this->hasIndependentBranchManager($tenant->id, $branch->id, $maker->id);

        if ($isPayrollFinal || $isPeriodReopen) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = null;
        } elseif ($amount > $hardCap) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = RuleCode::HARD_CAP_EXCEEDED->value;
            if ($tenant->sod_profile === 'LIGHT') {
                $requiresSingleOwnerOverride = true;
            }
        } elseif ($amount > $managerLimit) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = RuleCode::MANAGER_LIMIT_EXCEEDED->value;
            if ($tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin()) {
                $requiresSingleOwnerOverride = true;
            }
        } elseif (! $hasIndependentBranchManager) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = RuleCode::SOD_NO_INDEPENDENT_CHECKER->value;
            if ($tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin()) {
                $requiresSingleOwnerOverride = true;
            }
        }

        $now = now();
        $slaDueAt = $tierLevel === 2
            ? $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now)
            : $this->slaCalculator->addBusinessDays($tenant, $branchSlaDays, $branch->timezone ?: 'Asia/Jakarta', $now);

        $timeline = [
            [
                'action' => 'SUBMITTED',
                'actor_id' => $maker->id,
                'actor_name' => $maker->full_name,
                'role' => $maker->isTenantAdmin() ? 'TENANT_ADMIN' : implode(', ', $maker->roleCodes()),
                'tier_level' => $tierLevel,
                'rule_code' => $ruleCode,
                'notes' => (string) ($input['subject_summary'] ?? 'Submitted for approval'),
                'at' => $now->toIso8601String(),
            ],
        ];

        $item = ApprovalItem::create([
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'subject_type' => $subjectType,
            'subject_id' => ! empty($input['subject_id']) ? (string) $input['subject_id'] : Uuid::v7()->toRfc4122(),
            'subject_reference' => isset($input['subject_reference']) ? (string) $input['subject_reference'] : null,
            'subject_summary' => isset($input['subject_summary']) ? (string) $input['subject_summary'] : null,
            'maker_user_id' => $maker->id,
            'amount' => number_format($amount, 4, '.', ''),
            'tier_level' => $tierLevel,
            'status' => $status,
            'rule_code' => $ruleCode,
            'resubmit_count' => 0,
            'version' => 1,
            'first_submitted_at' => $now,
            'sla_due_at' => $slaDueAt,
            'has_anomaly_flag' => $hasAnomalyFlag,
            'requires_single_owner_override' => $requiresSingleOwnerOverride,
            'is_payroll_final' => $isPayrollFinal,
            'payroll_sub_batch' => $payrollSubBatch,
            'is_period_reopen' => $isPeriodReopen,
            'timeline' => $timeline,
            'is_sample_data' => false,
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $branch->id,
            actorId: $maker->id,
            eventType: $tierLevel === 2 ? 'APPROVAL_ESCALATED' : 'APPROVAL_SUBMITTED',
            ruleCode: $ruleCode,
            targetType: 'approval_item',
            targetId: $item->id,
            auditMetadata: [
                'subject_type' => $subjectType,
                'subject_reference' => $item->subject_reference,
                'amount' => $amount,
                'tier_level' => $tierLevel,
            ],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * Executes Approve / Reject / Request Changes with optimistic lock, SoD, Deputy COI,
     * in-flight rule re-evaluation, and Single-Owner Override enforcement.
     *
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem, escalated?: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function decide(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        string $decision,
        array $input,
        ?string $ipAddress = null,
    ): array {
        $actor->loadMissing('roles');
        $item->loadMissing(['branch', 'maker', 'decider']);

        // 1. Optimistic locking check (PRD 03 §6.3 item 4 -> 409 APPROVAL_STATE_CONFLICT)
        $expectedVersion = isset($input['version']) ? (int) $input['version'] : null;
        if (
            ($expectedVersion !== null && (int) $item->version !== $expectedVersion)
            || ! in_array($item->status, ['PENDING', 'ESCALATED'], true)
        ) {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'block' => $this->sodEngine->approvalStateConflict(
                    currentStatus: $item->status,
                    decidedByName: $item->decider?->full_name ?? 'System',
                    decidedAt: $item->decided_at?->toIso8601String() ?? $item->updated_at?->toIso8601String(),
                ),
            ];
        }

        // 2. Determine actor authority (TA, active Deputy, or Level 1 BM)
        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $this->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        if (! $isTa && $deputy === null && ! $isBm) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'APPROVAL_PERMISSION_REQUIRED',
                'message' => 'Only Branch Managers, Tenant Admins, or active Deputy Approvers can decide on approvals.',
            ];
        }

        // 3. Branch scope check for non-TA, non-Deputy Branch Managers
        if ($isBm && $deputy === null && $actor->branch_id !== $item->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $item->branch_id),
            ];
        }

        // 4. Tier 2 items can only be decided by TA or an eligible Deputy
        if ((int) $item->tier_level === 2 && ! $isTa && $deputy === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ESCALATED_TO_TENANT_ADMIN',
                'message' => 'This item has been escalated to Tenant Admin / Deputy level.',
            ];
        }

        // 5. Deputy Conflict of Interest & Payroll Privacy Guards (PRD 06 §6.9 & PRD 17 §9)
        if ($deputy !== null && (int) $item->tier_level === 2) {
            if ($item->is_payroll_final) {
                if (! $deputy->grant_payroll_final || in_array($item->payroll_sub_batch, ['EXECUTIVE', 'OWNER'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => new StructuredBlockPayload(
                            ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                            responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                            i18nKey: 'sod.error.deputy_payroll_restricted',
                            userMessage: 'Deputy Approver is blocked from Executive/Owner payroll sub-batches or ungranted payroll finalization.',
                            nextStepActor: 'TENANT_ADMIN',
                            auditMetadata: [
                                'deputy_assignment_id' => $deputy->id,
                                'payroll_sub_batch' => $item->payroll_sub_batch,
                            ],
                        ),
                    ];
                }
            }

            $coiBlock = $this->sodEngine->deputyConflictGuard(
                deputy: $deputy,
                makerUserId: $item->maker_user_id,
                transactionBranchId: $item->branch_id,
                deputyHomeBranchId: $actor->branch_id,
            );
            if ($coiBlock !== null) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $coiBlock];
            }
        }

        // 6. Handle REJECT or REQUEST_CHANGES (permitted even under SUSPENDED_READ_ONLY for cleanup)
        if ($decision === 'REJECT' || $decision === 'REQUEST_CHANGES') {
            $notes = trim((string) ($input['decision_notes'] ?? ''));
            if ($notes === '') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'DECISION_NOTES_REQUIRED',
                    'message' => 'A written reason is required when rejecting or requesting changes.',
                ];
            }

            $newStatus = $decision === 'REJECT' ? 'REJECTED' : 'REQUEST_CHANGES';
            $now = now();
            $timeline = is_array($item->timeline) ? $item->timeline : [];
            $timeline[] = [
                'action' => $newStatus,
                'actor_id' => $actor->id,
                'actor_name' => $deputy !== null ? "{$actor->full_name} (Deputy)" : $actor->full_name,
                'role' => $isTa ? 'TENANT_ADMIN' : ($deputy !== null ? 'DEPUTY_APPROVER' : 'BRANCH_MANAGER'),
                'notes' => $notes,
                'at' => $now->toIso8601String(),
            ];

            $item->forceFill([
                'status' => $newStatus,
                'decided_by' => $actor->id,
                'decided_at' => $now,
                'decision_notes' => $notes,
                'sla_paused_at' => $newStatus === 'REQUEST_CHANGES' ? $now : null,
                'version' => (int) $item->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $item->branch_id,
                actorId: $actor->id,
                eventType: $newStatus === 'REJECTED' ? 'APPROVAL_REJECTED' : 'APPROVAL_REQUEST_CHANGES',
                ruleCode: $item->rule_code,
                targetType: 'approval_item',
                targetId: $item->id,
                auditMetadata: [
                    'decision_notes' => $notes,
                    'is_deputy' => $deputy !== null,
                    'subject_type' => $item->subject_type,
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
        }

        // 7. APPROVE path: check Read-Only subscription block
        if ($tenant->status === 'SUSPENDED_READ_ONLY') {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->subscriptionReadOnly($actor, $tenant),
            ];
        }

        $rule = $this->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : self::DEFAULT_MANAGER_LIMIT;
        $hardCap = $rule !== null ? (float) $rule->hard_cap : self::DEFAULT_HARD_CAP;
        $amount = (float) $item->amount;

        // 8. Anti-Self-Approval Guard (with explicit Light-profile Single-Owner Override path for TA)
        $isSelfApproval = $item->maker_user_id === $actor->id;
        $singleOwnerOverrideUsed = false;

        if ($isSelfApproval) {
            $canSingleOwnerOverride = $isTa
                && $tenant->sod_profile === 'LIGHT'
                && ($tenant->single_owner_override_enabled || $item->requires_single_owner_override);

            if (! $canSingleOwnerOverride) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->selfApprovalGuard($item->maker_user_id, $actor->id),
                ];
            }

            // Single-owner override requires verified Auditor Email + 2FA + Online PIN + reason (PRD 06 §6.9 & PRD 16 §2.1)
            if ($tenant->auditor_email === null || $tenant->auditor_email_status !== 'VERIFIED') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->singleOwnerOverrideAuditorMissing(),
                ];
            }

            $mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Single-Owner Override');
            if ($mfaBlock !== null) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $mfaBlock];
            }

            if ($amount > $hardCap) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'block' => $this->sodEngine->hardCapExceeded($amount, $hardCap),
                ];
            }

            $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($input['online_pin'] ?? ''));
            if (! $pinCheck['ok']) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                    'message' => (string) ($pinCheck['message'] ?? 'Valid 6-8 digit Tenant Admin Online PIN is required for Single-Owner Override.'),
                ];
            }

            $overrideReason = trim((string) ($input['override_reason'] ?? $input['decision_notes'] ?? ''));
            if (mb_strlen($overrideReason) < 10) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'OVERRIDE_REASON_REQUIRED',
                    'message' => 'A written reason (minimum 10 characters) is required for Single-Owner Override.',
                ];
            }

            $singleOwnerOverrideUsed = true;
        }

        // 9. In-Flight Rule Re-Evaluation for Level 1 Branch Manager (PRD 03 §6.3 item 6)
        if (! $isTa && (int) $item->tier_level === 1 && $amount > $managerLimit) {
            $now = now();
            $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;
            $newSlaDue = $this->slaCalculator->addBusinessDays(
                $tenant,
                $taSlaDays,
                $tenant->default_timezone ?: 'Asia/Jakarta',
                $now,
            );
            $timeline = is_array($item->timeline) ? $item->timeline : [];
            $timeline[] = [
                'action' => 'ESCALATED',
                'actor_id' => $actor->id,
                'actor_name' => 'System (In-Flight Rule Check)',
                'role' => 'SYSTEM',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'notes' => 'Escalated to Tenant Admin because amount exceeds current Manager Limit.',
                'at' => $now->toIso8601String(),
            ];

            $item->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'sla_due_at' => $newSlaDue,
                'version' => (int) $item->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $item->branch_id,
                actorId: $actor->id,
                eventType: 'APPROVAL_ESCALATED',
                ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                targetType: 'approval_item',
                targetId: $item->id,
                auditMetadata: [
                    'amount' => $amount,
                    'manager_limit' => $managerLimit,
                    'trigger' => 'IN_FLIGHT_RE_EVALUATION',
                ],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider']), 'escalated' => true];
        }

        // 10. Executive Emergency Settlement check for Deputy when settlement sub-form is passed
        $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
        if ($settlement !== null && $deputy !== null && ! $deputy->grant_bank_settlement) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::DEPUTY_CONFLICT_OF_INTEREST,
                    responseCategory: RuleCode::DEPUTY_CONFLICT_OF_INTEREST->category(),
                    i18nKey: 'sod.error.deputy_bank_settlement_locked',
                    userMessage: 'Cash/Bank settlement execution is locked for Deputy Approvers unless explicitly granted by the Tenant Admin.',
                    nextStepActor: 'TENANT_ADMIN',
                ),
            ];
        }

        // 11. Finalize Approval
        $now = now();
        $notes = trim((string) ($input['override_reason'] ?? $input['decision_notes'] ?? ''));
        $timeline = is_array($item->timeline) ? $item->timeline : [];
        $timeline[] = [
            'action' => $singleOwnerOverrideUsed ? 'SINGLE_OWNER_OVERRIDE_APPROVED' : 'APPROVED',
            'actor_id' => $actor->id,
            'actor_name' => $deputy !== null ? "{$actor->full_name} (Deputy)" : $actor->full_name,
            'role' => $isTa ? 'TENANT_ADMIN' : ($deputy !== null ? 'DEPUTY_APPROVER' : 'BRANCH_MANAGER'),
            'rule_code' => $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : null,
            'notes' => $notes !== '' ? $notes : 'Approved',
            'settlement' => $settlement,
            'at' => $now->toIso8601String(),
        ];

        $item->forceFill([
            'status' => 'APPROVED',
            'rule_code' => $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : $item->rule_code,
            'decided_by' => $actor->id,
            'decided_at' => $now,
            'decision_notes' => $notes !== '' ? $notes : null,
            'version' => (int) $item->version + 1,
            'timeline' => $timeline,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $item->branch_id,
            actorId: $actor->id,
            eventType: $singleOwnerOverrideUsed ? 'SINGLE_OWNER_OVERRIDE' : 'APPROVAL_APPROVED',
            ruleCode: $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : null,
            targetType: 'approval_item',
            targetId: $item->id,
            auditMetadata: [
                'subject_type' => $item->subject_type,
                'subject_reference' => $item->subject_reference,
                'amount' => $amount,
                'tier_level' => (int) $item->tier_level,
                'is_deputy' => $deputy !== null,
                'single_owner_override' => $singleOwnerOverrideUsed,
                'auditor_email_notified' => $singleOwnerOverrideUsed || $settlement !== null ? $tenant->auditor_email : null,
                'settlement' => $settlement,
            ],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * Maker resubmits a REQUEST_CHANGES item; 2nd resubmit auto-escalates to Tenant Admin
     * with rule_code = APPROVAL_RESUBMIT_LIMIT_ESCALATED (PRD 03 §6.3 item 2).
     *
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, error: string, message: string}
     */
    public function resubmit(
        Tenant $tenant,
        User $maker,
        ApprovalItem $item,
        array $input,
        ?string $ipAddress = null,
    ): array {
        if ($item->maker_user_id !== $maker->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ONLY_MAKER_CAN_RESUBMIT',
                'message' => 'Only the original maker can resubmit a document returned for changes.',
            ];
        }

        if ($item->status !== 'REQUEST_CHANGES') {
            return [
                'ok' => false,
                'status' => Response::HTTP_CONFLICT,
                'error' => 'INVALID_RESUBMIT_STATE',
                'message' => 'Only items with REQUEST_CHANGES status can be resubmitted.',
            ];
        }

        $item->loadMissing('branch');
        $newResubmitCount = (int) $item->resubmit_count + 1;
        $newAmount = isset($input['amount']) ? (float) $input['amount'] : (float) $item->amount;
        $newSummary = isset($input['subject_summary']) ? (string) $input['subject_summary'] : $item->subject_summary;

        $rule = $this->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : self::DEFAULT_MANAGER_LIMIT;
        $branchSlaDays = $rule !== null ? (int) $rule->branch_sla_business_days : 1;
        $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;

        $tierLevel = 1;
        $status = 'PENDING';
        $ruleCode = null;

        if ($newResubmitCount >= 2) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = RuleCode::APPROVAL_RESUBMIT_LIMIT_ESCALATED->value;
        } elseif ($newAmount > $managerLimit) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            $ruleCode = RuleCode::MANAGER_LIMIT_EXCEEDED->value;
        }

        $now = now();
        $slaDueAt = $tierLevel === 2
            ? $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now)
            : $this->slaCalculator->addBusinessDays($tenant, $branchSlaDays, $item->branch?->timezone ?: 'Asia/Jakarta', $now);

        $timeline = is_array($item->timeline) ? $item->timeline : [];
        $timeline[] = [
            'action' => $newResubmitCount >= 2 ? 'RESUBMIT_ESCALATED' : 'RESUBMITTED',
            'actor_id' => $maker->id,
            'actor_name' => $maker->full_name,
            'role' => 'MAKER',
            'rule_code' => $ruleCode,
            'notes' => (string) ($input['resubmit_notes'] ?? "Resubmission #{$newResubmitCount}"),
            'at' => $now->toIso8601String(),
        ];

        $item->forceFill([
            'amount' => number_format($newAmount, 4, '.', ''),
            'subject_summary' => $newSummary,
            'resubmit_count' => $newResubmitCount,
            'tier_level' => $tierLevel,
            'status' => $status,
            'rule_code' => $ruleCode,
            'sla_due_at' => $slaDueAt,
            'sla_paused_at' => null,
            'decided_by' => null,
            'decided_at' => null,
            'decision_notes' => null,
            'version' => (int) $item->version + 1,
            'timeline' => $timeline,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $item->branch_id,
            actorId: $maker->id,
            eventType: $newResubmitCount >= 2 ? 'APPROVAL_RESUBMIT_ESCALATED' : 'APPROVAL_RESUBMITTED',
            ruleCode: $ruleCode,
            targetType: 'approval_item',
            targetId: $item->id,
            auditMetadata: [
                'resubmit_count' => $newResubmitCount,
                'amount' => $newAmount,
                'tier_level' => $tierLevel,
            ],
            ipAddress: $ipAddress,
        );

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * Checks the 5 deterministic Bulk Approve eligibility criteria (PRD 03 §6.3 item 4 & PRD 17 §5.2).
     *
     * @return array{eligible: bool, reason?: string}
     */
    public function evaluateBulkEligibility(ApprovalItem $item, float $managerLimit): array
    {
        $maxBulkAmount = $managerLimit * 0.10;
        if ((float) $item->amount > $maxBulkAmount) {
            return [
                'eligible' => false,
                'reason' => sprintf('Amount exceeds 10%% of Manager Limit (max Rp %s).', number_format($maxBulkAmount, 0, ',', '.')),
            ];
        }

        if ($item->is_payroll_final) {
            return ['eligible' => false, 'reason' => 'Payroll final items require individual review.'];
        }

        if ($item->is_period_reopen) {
            return ['eligible' => false, 'reason' => 'Accounting period reopen requests require individual review.'];
        }

        if ($item->has_anomaly_flag) {
            return ['eligible' => false, 'reason' => 'Items with anomaly or revoked-PIN flags require individual audit.'];
        }

        if ($item->requires_single_owner_override) {
            return ['eligible' => false, 'reason' => 'Single-owner override items require individual PIN confirmation.'];
        }

        return ['eligible' => true];
    }

    /**
     * In-flight re-evaluation when Tenant Admin tightens an ApprovalRule (PRD 03 §6.3 item 6).
     * Auto-escalates pending Tier 1 items whose amount now exceeds the tightened Manager Limit.
     */
    public function reevaluatePendingForRule(Tenant $tenant, ApprovalRule $rule, User $actor, ?string $ipAddress = null): int
    {
        $newLimit = (float) $rule->manager_limit;
        $taSlaDays = (int) $rule->ta_sla_business_days;

        $affected = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->where('subject_type', $rule->transaction_type)
            ->where('tier_level', 1)
            ->where('status', 'PENDING')
            ->where('amount', '>', $newLimit)
            ->get();

        $escalatedCount = 0;
        $now = now();

        foreach ($affected as $item) {
            $timeline = is_array($item->timeline) ? $item->timeline : [];
            $timeline[] = [
                'action' => 'ESCALATED',
                'actor_id' => $actor->id,
                'actor_name' => 'System (Rule Tightened)',
                'role' => 'SYSTEM',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'notes' => sprintf(
                    'Auto-escalated after Manager Limit for %s was tightened to Rp %s.',
                    $rule->transaction_type,
                    number_format($newLimit, 0, ',', '.'),
                ),
                'at' => $now->toIso8601String(),
            ];

            $item->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'sla_due_at' => $this->slaCalculator->addBusinessDays(
                    $tenant,
                    $taSlaDays,
                    $tenant->default_timezone ?: 'Asia/Jakarta',
                    $now,
                ),
                'version' => (int) $item->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $item->branch_id,
                actorId: $actor->id,
                eventType: 'APPROVAL_IN_FLIGHT_ESCALATED',
                ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                targetType: 'approval_item',
                targetId: $item->id,
                auditMetadata: [
                    'transaction_type' => $rule->transaction_type,
                    'new_manager_limit' => $newLimit,
                    'item_amount' => (float) $item->amount,
                ],
                ipAddress: $ipAddress,
            );

            $escalatedCount++;
        }

        return $escalatedCount;
    }

    private function hasIndependentBranchManager(string $tenantId, string $branchId, string $makerUserId): bool
    {
        return DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.branch_id', $branchId)
            ->where('users.status', 'ACTIVE')
            ->where('users.id', '!=', $makerUserId)
            ->where('roles.code', 'BRANCH_MANAGER')
            ->exists();
    }
}

