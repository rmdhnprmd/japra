<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Enums\RuleCode;
use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalRoutingResolver;
use App\Services\Approvals\ApprovalTimelineRecorder;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Maker resubmits a REQUEST_CHANGES item; 2nd resubmit auto-escalates to Tenant Admin
 * with rule_code = APPROVAL_RESUBMIT_LIMIT_ESCALATED (PRD 03 §6.3 item 2).
 */
final class ResubmitApprovalAction
{
    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly NotificationDispatcher $notifications,
        private readonly ApprovalRoutingResolver $routingResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, error: string, message: string}
     */
    public function execute(
        ApprovalWorkflowService $workflow,
        Tenant $tenant,
        User $maker,
        ApprovalItem $item,
        array $input,
        ?string $ipAddress = null,
    ): array {
        $expectedVersion = isset($input['version']) ? (int) $input['version'] : null;

        return DB::transaction(function () use (
            $workflow,
            $tenant,
            $maker,
            $item,
            $input,
            $expectedVersion,
            $ipAddress,
        ): array {
            /** @var ApprovalItem $lockedItem */
            $lockedItem = ApprovalItem::query()
                ->where('tenant_id', $tenant->id)
                ->with(['branch', 'decider'])
                ->lockForUpdate()
                ->findOrFail($item->id);

            if ($lockedItem->maker_user_id !== $maker->id) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_FORBIDDEN,
                    'error' => 'ONLY_MAKER_CAN_RESUBMIT',
                    'message' => 'Only the original maker can resubmit a document returned for changes.',
                ];
            }

            if ($expectedVersion !== null && (int) $lockedItem->version !== $expectedVersion) {
                $decidedByName = $lockedItem->decider?->full_name ?? 'System';
                $timestamp = ($lockedItem->decided_at ?? $lockedItem->updated_at ?? now())->toIso8601String();

                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => RuleCode::APPROVAL_STATE_CONFLICT->value,
                    'message' => "Already {$lockedItem->status} by {$decidedByName} at {$timestamp}. Refresh and retry with the latest version.",
                ];
            }

            if ($lockedItem->status !== 'REQUEST_CHANGES') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'INVALID_RESUBMIT_STATE',
                    'message' => 'Only items with REQUEST_CHANGES status can be resubmitted.',
                ];
            }

            $newResubmitCount = (int) $lockedItem->resubmit_count + 1;
            $newAmount = isset($input['amount']) ? (float) $input['amount'] : (float) $lockedItem->amount;
            $newSummary = isset($input['subject_summary']) ? (string) $input['subject_summary'] : $lockedItem->subject_summary;

            $rule = $workflow->resolveRule($tenant->id, $lockedItem->subject_type);
            $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
            $hardCap = $rule !== null ? (float) $rule->hard_cap : ApprovalWorkflowService::DEFAULT_HARD_CAP;
            $branchSlaDays = $rule !== null ? (int) $rule->branch_sla_business_days : 1;
            $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;

            [$tierLevel, $status, $ruleCode, $requiresSingleOwnerOverride] = $this->routingResolver->resolve(
                workflow: $workflow,
                tenant: $tenant,
                maker: $maker,
                branchId: $lockedItem->branch_id,
                amount: $newAmount,
                managerLimit: $managerLimit,
                hardCap: $hardCap,
                isPayrollFinal: (bool) $lockedItem->is_payroll_final,
                isPeriodReopen: (bool) $lockedItem->is_period_reopen,
            );

            if ($newResubmitCount >= 2) {
                $tierLevel = 2;
                $status = 'ESCALATED';
                $ruleCode = RuleCode::APPROVAL_RESUBMIT_LIMIT_ESCALATED->value;
            }

            $now = now();
            $slaDueAt = $tierLevel === 2
                ? $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now)
                : $this->slaCalculator->addBusinessDays($tenant, $branchSlaDays, $lockedItem->branch?->timezone ?: 'Asia/Jakarta', $now);
            $slaThresholds = $this->slaCalculator->computeSlaThresholds($now, $slaDueAt);

            $timeline = $this->timelineRecorder->append($lockedItem, [
                'action' => $newResubmitCount >= 2 ? 'RESUBMIT_ESCALATED' : 'RESUBMITTED',
                'actor_id' => $maker->id,
                'actor_name' => $maker->full_name,
                'role' => 'MAKER',
                'rule_code' => $ruleCode,
                'notes' => (string) ($input['resubmit_notes'] ?? "Resubmission #{$newResubmitCount}"),
                'at' => $now->toIso8601String(),
            ]);

            $lockedItem->forceFill([
                'amount' => number_format($newAmount, 4, '.', ''),
                'subject_summary' => $newSummary,
                'resubmit_count' => $newResubmitCount,
                'tier_level' => $tierLevel,
                'status' => $status,
                'rule_code' => $ruleCode,
                'requires_single_owner_override' => $requiresSingleOwnerOverride,
                'sla_due_at' => $slaDueAt,
                'sla_warning_at' => $slaThresholds['sla_warning_at'],
                'sla_breach_at' => $slaThresholds['sla_breach_at'],
                'sla_warning_sent_at' => null,
                'sla_breached_at' => null,
                'sla_paused_at' => null,
                'decided_by' => null,
                'decided_at' => null,
                'decision_notes' => null,
                'version' => (int) $lockedItem->version + 1,
                'timeline' => $timeline,
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedItem->branch_id,
                actorId: $maker->id,
                eventType: $newResubmitCount >= 2 ? 'APPROVAL_RESUBMIT_ESCALATED' : 'APPROVAL_RESUBMITTED',
                ruleCode: $ruleCode,
                targetType: 'approval_item',
                targetId: $lockedItem->id,
                auditMetadata: [
                    'resubmit_count' => $newResubmitCount,
                    'amount' => $newAmount,
                    'tier_level' => $tierLevel,
                ],
                ipAddress: $ipAddress,
            );

            $this->notifications->notifyApprovalPending($tenant->id, $lockedItem, $maker, isResubmit: true);
            ApprovalItemUpdatedEvent::dispatch(
                tenantId: (string) $lockedItem->tenant_id,
                approvalItemId: (string) $lockedItem->id,
                branchId: (string) $lockedItem->branch_id,
                makerUserId: (string) $lockedItem->maker_user_id,
                tierLevel: (int) $lockedItem->tier_level,
                status: (string) $lockedItem->status,
                eventAction: $newResubmitCount >= 2 ? 'RESUBMIT_ESCALATED' : 'RESUBMITTED',
                version: (int) $lockedItem->version,
                updatedAt: ($lockedItem->updated_at ?? $now)->toIso8601String(),
            );

            return ['ok' => true, 'item' => $lockedItem->fresh(['branch', 'maker', 'decider'])];
        });
    }
}
