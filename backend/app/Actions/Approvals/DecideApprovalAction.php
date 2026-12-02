<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalOutcomeDispatcher;
use App\Services\Approvals\ApprovalTimelineRecorder;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Approvals\SingleOwnerOverrideValidator;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Security\PinSecurityService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Approve / Reject / Request Changes with optimistic lock, SoD, Deputy COI,
 * in-flight rule re-evaluation, and Single-Owner Override enforcement.
 */
final class DecideApprovalAction
{
    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly SingleOwnerOverrideValidator $overrideValidator,
        private readonly ApprovalOutcomeDispatcher $outcomeDispatcher,
        private readonly PinSecurityService $pinSecurity,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly NotificationDispatcher $notifications,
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

        // 2-5. Actor authority, branch scope, tier check, and Deputy COI/payroll guards
        $isTa = $actor->isTenantAdmin();
        $deputy = ! $isTa ? $workflow->activeDeputyFor($actor) : null;
        $isBm = ! $isTa && $actor->hasRole('BRANCH_MANAGER');

        if ($authorityError = $this->validateAuthority($actor, $item, $isTa, $deputy, $isBm)) {
            return $authorityError;
        }

        // 6. Handle REJECT or REQUEST_CHANGES (permitted even under SUSPENDED_READ_ONLY for cleanup)
        if ($decision === 'REJECT' || $decision === 'REQUEST_CHANGES') {
            return $this->applyRejectOrRequestChanges($tenant, $actor, $item, $decision, $input, $isTa, $deputy, $ipAddress);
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

        // 8. Anti-Self-Approval Guard (with explicit Light-profile Single-Owner Override and Solo-Admin Payroll paths)
        $singleOwnerOverrideUsed = false;
        if ($item->maker_user_id === $actor->id) {
            $activeAdminsCount = $isTa ? $this->roleDirectory->countActiveTenantAdmins($tenant->id) : 0;

            if ($item->is_payroll_final) {
                if ($item->payroll_sub_batch === 'OWNER' && $isTa && $activeAdminsCount < 2) {
                    // Solo-Admin Owner Payroll proceeds into PayrollApprovalOutcomeHandler:
                    // STRICT issues a 256-bit Auditor Challenge (AWAITING_AUDITOR_SIGN_OFF);
                    // LIGHT enforces Verified Auditor Email + Online PIN.
                } elseif ($item->payroll_sub_batch === 'EXECUTIVE' && $isTa && $activeAdminsCount < 2) {
                    // Only Tenant Admin is authorized to process Executive salaries in a Solo-Admin workspace.
                } else {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_FORBIDDEN,
                        'block' => new StructuredBlockPayload(
                            ruleCode: \App\Enums\SecurityErrorCode::PAYROLL_SELF_ACTION_BLOCKED,
                            responseCategory: 'BLOCK',
                            i18nKey: 'security.error.payroll_self_action_blocked',
                            userMessage: $item->payroll_sub_batch === 'OWNER'
                                ? 'Multi-Admin policy: a Co-Admin must approve Owner Payroll sub-batches.'
                                : 'Payroll self-approval is strictly blocked.',
                            nextStepActor: $activeAdminsCount >= 2 ? 'CO_ADMIN' : 'TENANT_ADMIN',
                            auditMetadata: [
                                'approval_item_id' => $item->id,
                                'payroll_sub_batch' => $item->payroll_sub_batch,
                            ],
                        ),
                    ];
                }
            } else {
                $overrideCheck = $this->overrideValidator->validate($tenant, $actor, $item, $isTa, $amount, $hardCap, $input);
                if (! $overrideCheck['ok']) {
                    return $overrideCheck;
                }
                $singleOwnerOverrideUsed = true;
            }
        }

        // 9. In-Flight Rule Re-Evaluation for Level 1 Branch Manager (PRD 03 §6.3 item 6)
        if (! $isTa && (int) $item->tier_level === 1 && $amount > $managerLimit) {
            return $this->escalateInFlight($tenant, $actor, $item, $rule, $amount, $managerLimit, $ipAddress);
        }

        // 9B. High-Risk Period Reopen Governance Gate (TA Online PIN + MFA + 24h cooling + Auditor Email when solo TA)
        if ($item->is_period_reopen || strtoupper((string) $item->subject_type) === 'PERIOD_REOPEN') {
            if (! $isTa) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'error' => 'TENANT_ADMIN_REQUIRED',
                    'message' => 'Accounting Period Reopen requires Tenant Admin authorization with Online PIN.',
                ];
            }

            if ($mfaBlock = $this->sodEngine->mfaRequiredGuard($actor, 'Accounting Period Reopen')) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $mfaBlock];
            }

            if ($coolingBlock = $this->sodEngine->pinCoolingGuard($tenant, 'Accounting Period Reopen')) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $coolingBlock];
            }

            if ($this->roleDirectory->countActiveTenantAdmins($tenant->id) < 2) {
                if ($auditorBlock = $this->sodEngine->auditorEmailGuard($tenant, 'Accounting Period Reopen')) {
                    return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $auditorBlock];
                }
            }

            if (! $singleOwnerOverrideUsed) {
                $pinCheck = $this->pinSecurity->verifyOnlinePin($actor, (string) ($input['online_pin'] ?? ''));
                if (! $pinCheck['ok']) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => (string) ($pinCheck['code'] ?? 'INVALID_ONLINE_PIN'),
                        'message' => (string) ($pinCheck['message'] ?? 'Valid Tenant Admin Online PIN is required for Accounting Period Reopen.'),
                    ];
                }
            }
        }

        // 10. Executive Emergency Settlement check for Deputy when settlement sub-form is passed or AP_SETTLEMENT
        $settlement = isset($input['settlement']) && is_array($input['settlement']) ? $input['settlement'] : null;
        if (($settlement !== null || strtoupper((string) $item->subject_type) === 'AP_SETTLEMENT') && $deputy !== null && ! $deputy->grant_bank_settlement) {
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
        return $this->finalizeApproval(
            tenant: $tenant,
            actor: $actor,
            item: $item,
            input: $input,
            isTa: $isTa,
            deputy: $deputy,
            amount: $amount,
            singleOwnerOverrideUsed: $singleOwnerOverrideUsed,
            settlement: $settlement,
            ipAddress: $ipAddress,
        );
    }

    /**
     * @return array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}|null
     */
    private function validateAuthority(
        User $actor,
        ApprovalItem $item,
        bool $isTa,
        ?DeputyAssignment $deputy,
        bool $isBm,
    ): ?array {
        if (! $isTa && $deputy === null && ! $isBm) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'APPROVAL_PERMISSION_REQUIRED',
                'message' => 'Only Branch Managers, Tenant Admins, or active Deputy Approvers can decide on approvals.',
            ];
        }

        if ($isBm && $deputy === null && $actor->branch_id !== $item->branch_id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) $actor->branch_id, $item->branch_id),
            ];
        }

        if ((int) $item->tier_level === 2 && ! $isTa && $deputy === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'error' => 'ESCALATED_TO_TENANT_ADMIN',
                'message' => 'This item has been escalated to Tenant Admin / Deputy level.',
            ];
        }

        if ($deputy !== null && (int) $item->tier_level === 2) {
            if ($item->is_payroll_final && (! $deputy->grant_payroll_final || in_array($item->payroll_sub_batch, ['EXECUTIVE', 'OWNER'], true))) {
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

        return null;
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    private function applyRejectOrRequestChanges(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        string $decision,
        array $input,
        bool $isTa,
        ?DeputyAssignment $deputy,
        ?string $ipAddress,
    ): array {
        if ($selfBlock = $this->sodEngine->selfApprovalGuard($item->maker_user_id, $actor->id)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $selfBlock,
            ];
        }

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
        $timeline = $this->timelineRecorder->append($item, [
            'action' => $newStatus,
            'actor_id' => $actor->id,
            'actor_name' => $deputy !== null ? "{$actor->full_name} (Deputy)" : $actor->full_name,
            'role' => $isTa ? 'TENANT_ADMIN' : ($deputy !== null ? 'DEPUTY_APPROVER' : 'BRANCH_MANAGER'),
            'notes' => $notes,
            'at' => $now->toIso8601String(),
        ]);

        DB::transaction(function () use ($tenant, $actor, $item, $newStatus, $notes, $now, $timeline, $deputy, $ipAddress): void {
            $item->forceFill([
                'status' => $newStatus,
                'decided_by' => $actor->id,
                'decided_at' => $now,
                'decision_notes' => $notes,
                'sla_paused_at' => $newStatus === 'REQUEST_CHANGES' ? $now : null,
                'version' => (int) $item->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->outcomeDispatcher->handle($item, $newStatus, $actor);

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

            $this->notifications->notifyApprovalDecided($tenant->id, $item, $actor, $newStatus, $notes);
        });

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * @return array{ok: true, item: ApprovalItem, escalated: true}
     */
    private function escalateInFlight(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        ?ApprovalRule $rule,
        float $amount,
        float $managerLimit,
        ?string $ipAddress,
    ): array {
        $now = now();
        $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;
        $newSlaDue = $this->slaCalculator->addBusinessDays(
            $tenant,
            $taSlaDays,
            $tenant->default_timezone ?: 'Asia/Jakarta',
            $now,
        );
        $timeline = $this->timelineRecorder->append($item, [
            'action' => 'ESCALATED',
            'actor_id' => $actor->id,
            'actor_name' => 'System (In-Flight Rule Check)',
            'role' => 'SYSTEM',
            'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
            'notes' => 'Escalated to Tenant Admin because amount exceeds current Manager Limit.',
            'at' => $now->toIso8601String(),
        ]);

        DB::transaction(function () use ($tenant, $actor, $item, $newSlaDue, $timeline, $amount, $managerLimit, $ipAddress): void {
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

            $this->notifications->notifyApprovalPending($tenant->id, $item, $actor, isInFlightEscalation: true);
        });

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider']), 'escalated' => true];
    }

    /**
     * @param  array<string, mixed>  $input
     * @param  array<string, mixed>|null  $settlement
     * @return array{ok: true, item: ApprovalItem}
     */
    private function finalizeApproval(
        Tenant $tenant,
        User $actor,
        ApprovalItem $item,
        array $input,
        bool $isTa,
        ?DeputyAssignment $deputy,
        float $amount,
        bool $singleOwnerOverrideUsed,
        ?array $settlement,
        ?string $ipAddress,
    ): array {
        $now = now();
        $notes = trim((string) ($input['override_reason'] ?? $input['decision_notes'] ?? ''));
        $timeline = $this->timelineRecorder->append($item, [
            'action' => $singleOwnerOverrideUsed ? 'SINGLE_OWNER_OVERRIDE_APPROVED' : 'APPROVED',
            'actor_id' => $actor->id,
            'actor_name' => $deputy !== null ? "{$actor->full_name} (Deputy)" : $actor->full_name,
            'role' => $isTa ? 'TENANT_ADMIN' : ($deputy !== null ? 'DEPUTY_APPROVER' : 'BRANCH_MANAGER'),
            'rule_code' => $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : null,
            'notes' => $notes !== '' ? $notes : 'Approved',
            'settlement' => $settlement,
            'at' => $now->toIso8601String(),
        ]);

        try {
            DB::transaction(function () use (
                $tenant,
                $actor,
                $item,
                $input,
                $now,
                $notes,
                $timeline,
                $singleOwnerOverrideUsed,
                $amount,
                $deputy,
                $settlement,
                $ipAddress,
            ): void {
                $item->forceFill([
                    'status' => 'APPROVED',
                    'rule_code' => $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : $item->rule_code,
                    'decided_by' => $actor->id,
                    'decided_at' => $now,
                    'decision_notes' => $notes !== '' ? $notes : null,
                    'version' => (int) $item->version + 1,
                    'timeline' => $timeline,
                ])->save();

                $this->outcomeDispatcher->handle($item, 'APPROVED', $actor, $input, $ipAddress);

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

                $this->notifications->notifyApprovalDecided($tenant->id, $item, $actor, 'APPROVED', $notes);
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'APPROVAL_EXECUTION_ERROR', 'message' => $e->getMessage()];
        }

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }
}

