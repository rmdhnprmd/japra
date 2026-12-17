<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Persists approval state transitions (Reject/Request Changes, In-Flight Escalation,
 * Final Approval) under row-level lock with timeline, outcome dispatch, audit, and notifications.
 */
final class ApprovalDecisionRecorder
{
    public function __construct(
        private readonly ApprovalDecisionGuard $guard,
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly ApprovalOutcomeDispatcher $outcomeDispatcher,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function applyRejectOrRequestChanges(
        Tenant $tenant, User $actor, ApprovalItem $item, string $decision, array $input,
        bool $isTa, ?DeputyAssignment $deputy, int $expectedVersion, ?string $ipAddress,
    ): array {
        if ($selfBlock = $this->guard->checkRejectSelfAction($item, $actor)) {
            return $selfBlock;
        }

        $notes = trim((string) ($input['decision_notes'] ?? ''));
        if ($notes === '') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'DECISION_NOTES_REQUIRED', 'message' => 'A written reason is required when rejecting or requesting changes.'];
        }

        $newStatus = $decision === 'REJECT' ? 'REJECTED' : 'REQUEST_CHANGES';
        $now = now();

        $conflict = $this->runLockedTransition($tenant, $item, $expectedVersion, function (ApprovalItem $locked) use (
            $tenant, $actor, $newStatus, $notes, $now, $isTa, $deputy, $ipAddress,
        ): void {
            $timeline = $this->timelineRecorder->append($locked, [
                ...$this->actorMeta($actor, $isTa, $deputy),
                'action' => $newStatus,
                'notes' => $notes,
                'at' => $now->toIso8601String(),
            ]);

            $locked->forceFill([
                'status' => $newStatus,
                'decided_by' => $actor->id,
                'decided_at' => $now,
                'decision_notes' => $notes,
                'sla_paused_at' => $newStatus === 'REQUEST_CHANGES' ? $now : null,
                'version' => (int) $locked->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->outcomeDispatcher->handle($locked, $newStatus, $actor);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: $newStatus === 'REJECTED' ? 'APPROVAL_REJECTED' : 'APPROVAL_REQUEST_CHANGES',
                ruleCode: $locked->rule_code,
                targetType: 'approval_item',
                targetId: $locked->id,
                auditMetadata: ['decision_notes' => $notes, 'is_deputy' => $deputy !== null, 'subject_type' => $locked->subject_type],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyApprovalDecided($tenant->id, $locked, $actor, $newStatus, $notes);
            ApprovalItemUpdatedEvent::dispatch(
                tenantId: (string) $locked->tenant_id,
                approvalItemId: (string) $locked->id,
                branchId: (string) $locked->branch_id,
                makerUserId: (string) $locked->maker_user_id,
                tierLevel: (int) $locked->tier_level,
                status: (string) $locked->status,
                eventAction: $newStatus,
                version: (int) $locked->version,
                updatedAt: ($locked->updated_at ?? $now)->toIso8601String(),
            );
        });

        return $conflict ?? ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * @return array{ok: true, item: ApprovalItem, escalated: true}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function escalateInFlight(
        Tenant $tenant, User $actor, ApprovalItem $item, ?ApprovalRule $rule,
        float $amount, float $managerLimit, int $expectedVersion, ?string $ipAddress,
    ): array {
        $now = now();
        $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;
        $newSlaDue = $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now);
        $slaThresholds = $this->slaCalculator->computeSlaThresholds($now, $newSlaDue);

        $conflict = $this->runLockedTransition($tenant, $item, $expectedVersion, function (ApprovalItem $locked) use (
            $tenant, $actor, $newSlaDue, $slaThresholds, $now, $amount, $managerLimit, $ipAddress,
        ): void {
            $timeline = $this->timelineRecorder->append($locked, [
                'action' => 'ESCALATED',
                'actor_id' => $actor->id,
                'actor_name' => 'System (In-Flight Rule Check)',
                'role' => 'SYSTEM',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'notes' => 'Escalated to Tenant Admin because amount exceeds current Manager Limit.',
                'at' => $now->toIso8601String(),
            ]);

            $locked->forceFill([
                'tier_level' => 2,
                'status' => 'ESCALATED',
                'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                'sla_due_at' => $newSlaDue,
                'sla_warning_at' => $slaThresholds['sla_warning_at'],
                'sla_breach_at' => $slaThresholds['sla_breach_at'],
                'sla_warning_sent_at' => null,
                'sla_breached_at' => null,
                'version' => (int) $locked->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $locked->branch_id,
                actorId: $actor->id,
                eventType: 'APPROVAL_ESCALATED',
                ruleCode: RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                targetType: 'approval_item',
                targetId: $locked->id,
                auditMetadata: ['amount' => $amount, 'manager_limit' => $managerLimit, 'trigger' => 'IN_FLIGHT_RE_EVALUATION'],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyApprovalPending($tenant->id, $locked, $actor, isInFlightEscalation: true);
            ApprovalItemUpdatedEvent::dispatch(
                tenantId: (string) $locked->tenant_id,
                approvalItemId: (string) $locked->id,
                branchId: (string) $locked->branch_id,
                makerUserId: (string) $locked->maker_user_id,
                tierLevel: (int) $locked->tier_level,
                status: (string) $locked->status,
                eventAction: 'ESCALATED',
                version: (int) $locked->version,
                updatedAt: ($locked->updated_at ?? $now)->toIso8601String(),
            );
        });

        return $conflict ?? ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider']), 'escalated' => true];
    }

    /**
     * @param  array<string, mixed>  $input
     * @param  array<string, mixed>|null  $settlement
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function finalizeApproval(
        Tenant $tenant, User $actor, ApprovalItem $item, array $input, bool $isTa, ?DeputyAssignment $deputy,
        float $amount, bool $singleOwnerOverrideUsed, ?array $settlement, int $expectedVersion, ?string $ipAddress,
    ): array {
        $now = now();
        $notes = trim((string) ($input['override_reason'] ?? $input['decision_notes'] ?? ''));

        try {
            $conflict = $this->runLockedTransition($tenant, $item, $expectedVersion, function (ApprovalItem $locked) use (
                $tenant, $actor, $input, $now, $notes, $isTa,
                $singleOwnerOverrideUsed, $amount, $deputy, $settlement, $ipAddress,
            ): void {
                $overrideRule = $singleOwnerOverrideUsed ? RuleCode::SINGLE_OWNER_OVERRIDE->value : null;
                $timeline = $this->timelineRecorder->append($locked, [
                    ...$this->actorMeta($actor, $isTa, $deputy),
                    'action' => $singleOwnerOverrideUsed ? 'SINGLE_OWNER_OVERRIDE_APPROVED' : 'APPROVED',
                    'rule_code' => $overrideRule,
                    'notes' => $notes !== '' ? $notes : 'Approved',
                    'settlement' => $settlement,
                    'at' => $now->toIso8601String(),
                ]);

                $locked->forceFill([
                    'status' => 'APPROVED',
                    'rule_code' => $overrideRule ?? $locked->rule_code,
                    'decided_by' => $actor->id,
                    'decided_at' => $now,
                    'decision_notes' => $notes !== '' ? $notes : null,
                    'version' => (int) $locked->version + 1,
                    'timeline' => $timeline,
                ])->save();

                $this->outcomeDispatcher->handle($locked, 'APPROVED', $actor, $input, $ipAddress);

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: $actor->id,
                    eventType: $singleOwnerOverrideUsed ? 'SINGLE_OWNER_OVERRIDE' : 'APPROVAL_APPROVED',
                    ruleCode: $overrideRule,
                    targetType: 'approval_item',
                    targetId: $locked->id,
                    auditMetadata: [
                        'subject_type' => $locked->subject_type,
                        'subject_reference' => $locked->subject_reference,
                        'amount' => $amount,
                        'tier_level' => (int) $locked->tier_level,
                        'is_deputy' => $deputy !== null,
                        'single_owner_override' => $singleOwnerOverrideUsed,
                        'auditor_email_notified' => $singleOwnerOverrideUsed || $settlement !== null ? $tenant->auditor_email : null,
                        'settlement' => $settlement,
                    ],
                    ipAddress: $ipAddress,
                );

                $this->notifications->notifyApprovalDecided($tenant->id, $locked, $actor, 'APPROVED', $notes);
                ApprovalItemUpdatedEvent::dispatch(
                    tenantId: (string) $locked->tenant_id,
                    approvalItemId: (string) $locked->id,
                    branchId: (string) $locked->branch_id,
                    makerUserId: (string) $locked->maker_user_id,
                    tierLevel: (int) $locked->tier_level,
                    status: (string) $locked->status,
                    eventAction: 'APPROVED',
                    version: (int) $locked->version,
                    updatedAt: ($locked->updated_at ?? $now)->toIso8601String(),
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'APPROVAL_EXECUTION_ERROR', 'message' => $e->getMessage()];
        }

        return $conflict ?? ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * @param  callable(ApprovalItem): void  $mutate
     * @return array{ok: false, status: int, block: StructuredBlockPayload}|null
     */
    private function runLockedTransition(Tenant $tenant, ApprovalItem $item, int $expectedVersion, callable $mutate): ?array
    {
        return DB::transaction(function () use ($tenant, $item, $expectedVersion, $mutate): ?array {
            /** @var ApprovalItem $locked */
            $locked = ApprovalItem::query()->where('tenant_id', $tenant->id)->lockForUpdate()->findOrFail($item->id);
            if ($conflict = $this->guard->checkVersionConflict($locked, $expectedVersion)) {
                return $conflict;
            }
            $mutate($locked);

            return null;
        });
    }

    /**
     * @return array{actor_id: string, actor_name: string, role: string}
     */
    private function actorMeta(User $actor, bool $isTa, ?DeputyAssignment $deputy): array
    {
        return [
            'actor_id' => $actor->id,
            'actor_name' => $deputy !== null ? "{$actor->full_name} (Deputy)" : $actor->full_name,
            'role' => $isTa ? 'TENANT_ADMIN' : ($deputy !== null ? 'DEPUTY_APPROVER' : 'BRANCH_MANAGER'),
        ];
    }
}
