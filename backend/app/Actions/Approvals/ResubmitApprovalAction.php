<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Models\User;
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

        $rule = $workflow->resolveRule($tenant->id, $item->subject_type);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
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

        $timeline = $this->timelineRecorder->append($item, [
            'action' => $newResubmitCount >= 2 ? 'RESUBMIT_ESCALATED' : 'RESUBMITTED',
            'actor_id' => $maker->id,
            'actor_name' => $maker->full_name,
            'role' => 'MAKER',
            'rule_code' => $ruleCode,
            'notes' => (string) ($input['resubmit_notes'] ?? "Resubmission #{$newResubmitCount}"),
            'at' => $now->toIso8601String(),
        ]);

        DB::transaction(function () use (
            $tenant,
            $maker,
            $item,
            $newAmount,
            $newSummary,
            $newResubmitCount,
            $tierLevel,
            $status,
            $ruleCode,
            $slaDueAt,
            $timeline,
            $ipAddress,
        ): void {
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

            $this->notifications->notifyApprovalPending($tenant->id, $item, $maker, isResubmit: true);
        });

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }
}

