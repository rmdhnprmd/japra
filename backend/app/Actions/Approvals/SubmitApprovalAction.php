<?php

declare(strict_types=1);

namespace App\Actions\Approvals;

use App\Data\StructuredBlockPayload;
use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalRoutingResolver;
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
    public const ORIGIN_MANUAL_PUBLIC_API = 'MANUAL_PUBLIC_API';

    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly NotificationDispatcher $notifications,
        private readonly ApprovalRoutingResolver $routingResolver,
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

        $isPublicManual = ($input['_submission_origin'] ?? null) === self::ORIGIN_MANUAL_PUBLIC_API;
        $subjectType = strtoupper((string) $input['subject_type']);
        $amount = (float) ($input['amount'] ?? 0);
        $isPayrollFinal = $isPublicManual
            ? ($subjectType === 'PAYROLL_FINAL')
            : (bool) ($input['is_payroll_final'] ?? ($subjectType === 'PAYROLL_FINAL'));
        $payrollSubBatch = $isPublicManual
            ? ($isPayrollFinal ? 'REGULAR' : null)
            : (isset($input['payroll_sub_batch']) && $input['payroll_sub_batch'] !== ''
                ? strtoupper((string) $input['payroll_sub_batch'])
                : ($isPayrollFinal ? 'REGULAR' : null));
        $isPeriodReopen = $isPublicManual
            ? ($subjectType === 'PERIOD_REOPEN')
            : (bool) ($input['is_period_reopen'] ?? ($subjectType === 'PERIOD_REOPEN'));
        $hasAnomalyFlag = $isPublicManual ? false : (bool) ($input['has_anomaly_flag'] ?? false);
        $subjectId = $isPublicManual || empty($input['subject_id'])
            ? Uuid::v7()->toRfc4122()
            : (string) $input['subject_id'];
        $actionPayload = $isPublicManual
            ? ['submission_origin' => self::ORIGIN_MANUAL_PUBLIC_API]
            : (isset($input['action_payload']) && is_array($input['action_payload']) ? $input['action_payload'] : null);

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

        [$tierLevel, $status, $ruleCode, $requiresSingleOwnerOverride] = $this->routingResolver->resolve(
            workflow: $workflow,
            tenant: $tenant,
            maker: $maker,
            branchId: $branch->id,
            amount: $amount,
            managerLimit: $managerLimit,
            hardCap: $hardCap,
            isPayrollFinal: $isPayrollFinal,
            isPeriodReopen: $isPeriodReopen,
        );

        if (! $isPublicManual && isset($input['force_tier_level']) && (int) $input['force_tier_level'] === 2) {
            $tierLevel = 2;
            $status = 'ESCALATED';
            if (isset($input['force_rule_code']) && trim((string) $input['force_rule_code']) !== '') {
                $ruleCode = (string) $input['force_rule_code'];
            }
        }

        $now = now();
        $slaDueAt = $tierLevel === 2
            ? $this->slaCalculator->addBusinessDays($tenant, $taSlaDays, $tenant->default_timezone ?: 'Asia/Jakarta', $now)
            : $this->slaCalculator->addBusinessDays($tenant, $branchSlaDays, $branch->timezone ?: 'Asia/Jakarta', $now);
        $slaThresholds = $this->slaCalculator->computeSlaThresholds($now, $slaDueAt);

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
            $subjectId,
            $amount,
            $tierLevel,
            $status,
            $ruleCode,
            $now,
            $slaDueAt,
            $slaThresholds,
            $hasAnomalyFlag,
            $requiresSingleOwnerOverride,
            $isPayrollFinal,
            $payrollSubBatch,
            $isPeriodReopen,
            $timeline,
            $actionPayload,
            $ipAddress,
        ): ApprovalItem {
            $item = ApprovalItem::create([
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'subject_type' => $subjectType,
                'subject_id' => $subjectId,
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
                'sla_warning_at' => $slaThresholds['sla_warning_at'],
                'sla_breach_at' => $slaThresholds['sla_breach_at'],
                'has_anomaly_flag' => $hasAnomalyFlag,
                'requires_single_owner_override' => $requiresSingleOwnerOverride,
                'is_payroll_final' => $isPayrollFinal,
                'payroll_sub_batch' => $payrollSubBatch,
                'is_period_reopen' => $isPeriodReopen,
                'timeline' => $timeline,
                'action_payload' => $actionPayload,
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
            ApprovalItemUpdatedEvent::dispatch(
                tenantId: (string) $item->tenant_id,
                approvalItemId: (string) $item->id,
                branchId: (string) $item->branch_id,
                makerUserId: (string) $item->maker_user_id,
                tierLevel: (int) $item->tier_level,
                status: (string) $item->status,
                eventAction: $tierLevel === 2 ? 'ESCALATED' : 'SUBMITTED',
                version: (int) $item->version,
                updatedAt: ($item->updated_at ?? $now)->toIso8601String(),
            );

            return $item;
        });

        return ['ok' => true, 'item' => $item->fresh(['branch', 'maker', 'decider'])];
    }
}
