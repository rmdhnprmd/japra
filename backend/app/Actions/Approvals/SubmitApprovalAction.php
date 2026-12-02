<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalTimelineRecorder;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Approvals\BusinessDaySlaCalculator;
use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Submits a new operational document into the Approval Inbox, applying initial SoD & Tier routing.
 */
final class SubmitApprovalAction
{
    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function execute(
        ApprovalWorkflowService $workflow,
        Tenant $tenant,
        User $maker,
        Branch $branch,
        array $input,
        ?string $ipAddress = null,
    ): array {
        $maker->loadMissing('roles');

        $subjectType = strtoupper((string) $input['subject_type']);
        $amount = (float) ($input['amount'] ?? 0);
        $isPayrollFinal = (bool) ($input['is_payroll_final'] ?? ($subjectType === 'PAYROLL_FINAL'));
        $payrollSubBatch = isset($input['payroll_sub_batch']) && $input['payroll_sub_batch'] !== ''
            ? strtoupper((string) $input['payroll_sub_batch'])
            : ($isPayrollFinal ? 'REGULAR' : null);
        $isPeriodReopen = (bool) ($input['is_period_reopen'] ?? ($subjectType === 'PERIOD_REOPEN'));
        $hasAnomalyFlag = (bool) ($input['has_anomaly_flag'] ?? false);

        // 1. Strict TA cannot initiate branch transactions outside Trial sandbox (except TA-only Executive/Owner payroll)
        if (! ($isPayrollFinal && in_array($payrollSubBatch, ['EXECUTIVE', 'OWNER'], true))) {
            $strictBlock = $this->sodEngine->strictTaCreateBlocked($tenant, $maker);
            if ($strictBlock !== null) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $strictBlock];
            }
        }

        // 2. Branch-scoped makers can only submit for their own branch.
        //    A non-TA maker without a branch assignment has no branch scope at all (1 Account = 1 Branch),
        //    so they must not be able to submit for an arbitrary branch (parity with OperationalAccessGuard).
        if (! $maker->isTenantAdmin() && ($maker->branch_id === null || $maker->branch_id !== $branch->id)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch((string) ($maker->branch_id ?? ''), $branch->id),
            ];
        }

        $rule = $workflow->resolveRule($tenant->id, $subjectType);
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        $hardCap = $rule !== null ? (float) $rule->hard_cap : ApprovalWorkflowService::DEFAULT_HARD_CAP;
        $branchSlaDays = $rule !== null ? (int) $rule->branch_sla_business_days : 1;
        $taSlaDays = $rule !== null ? (int) $rule->ta_sla_business_days : 1;

        [$tierLevel, $status, $ruleCode, $requiresSingleOwnerOverride] = $this->resolveInitialRouting(
            workflow: $workflow,
            tenant: $tenant,
            maker: $maker,
            branch: $branch,
            amount: $amount,
            managerLimit: $managerLimit,
            hardCap: $hardCap,
            isPayrollFinal: $isPayrollFinal,
            isPeriodReopen: $isPeriodReopen,
        );

        $now = now();
        $slaDueAt = $tierLevel === 2
            ? $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now)
            : $this->slaCalculator->addBusinessDays($tenant, $branchSlaDays, $branch->timezone ?: 'Asia/Jakarta', $now);

        $timeline = $this->timelineRecorder->initial([
            'action' => 'SUBMITTED',
            'actor_id' => $maker->id,
            'actor_name' => $maker->full_name,
            'role' => $maker->isTenantAdmin() ? 'TENANT_ADMIN' : implode(', ', $maker->roleCodes()),
            'tier_level' => $tierLevel,
            'rule_code' => $ruleCode,
            'notes' => (string) ($input['subject_summary'] ?? 'Submitted for approval'),
            'at' => $now->toIso8601String(),
        ]);

        $item = DB::transaction(function () use (
            $tenant,
            $branch,
            $maker,
            $input,
            $subjectType,
            $amount,
            $tierLevel,
            $status,
            $ruleCode,
            $now,
            $slaDueAt,
            $hasAnomalyFlag,
            $requiresSingleOwnerOverride,
            $isPayrollFinal,
            $payrollSubBatch,
            $isPeriodReopen,
            $timeline,
            $ipAddress,
        ): ApprovalItem {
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
                'action_payload' => isset($input['action_payload']) && is_array($input['action_payload']) ? $input['action_payload'] : null,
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

            $this->notifications->notifyApprovalPending($tenant->id, $item, $maker);

            return $item;
        });

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }

    /**
     * @return array{0: int, 1: string, 2: ?string, 3: bool}
     */
    private function resolveInitialRouting(
        ApprovalWorkflowService $workflow,
        Tenant $tenant,
        User $maker,
        Branch $branch,
        float $amount,
        float $managerLimit,
        float $hardCap,
        bool $isPayrollFinal,
        bool $isPeriodReopen,
    ): array {
        $hasIndependentBranchManager = $workflow->hasIndependentBranchManager($tenant->id, $branch->id, $maker->id);

        if ($isPayrollFinal || $isPeriodReopen) {
            return [2, 'ESCALATED', null, false];
        }

        if ($amount > $hardCap) {
            return [2, 'ESCALATED', RuleCode::HARD_CAP_EXCEEDED->value, $tenant->sod_profile === 'LIGHT'];
        }

        if ($amount > $managerLimit) {
            return [
                2,
                'ESCALATED',
                RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                $tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin(),
            ];
        }

        if (! $hasIndependentBranchManager) {
            return [
                2,
                'ESCALATED',
                RuleCode::SOD_NO_INDEPENDENT_CHECKER->value,
                $tenant->sod_profile === 'LIGHT' && $maker->isTenantAdmin(),
            ];
        }

        return [1, 'PENDING', null, false];
    }
}

