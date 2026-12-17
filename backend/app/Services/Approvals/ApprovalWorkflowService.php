<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Actions\Approvals\DecideApprovalAction;
use App\Actions\Approvals\ResubmitApprovalAction;
use App\Actions\Approvals\SubmitApprovalAction;
use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Events\Approvals\ApprovalItemUpdatedEvent;
use App\Models\ApprovalItem;
use App\Models\ApprovalRule;
use App\Models\Branch;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Deterministic multi-tier Approval & SoD Workflow Engine facade (PRD 03 §6.3, PRD 06 §6.9, PRD 16 §4.1, PRD 17 §5).
 */
final class ApprovalWorkflowService
{
    public const DEFAULT_MANAGER_LIMIT = 10000000.0;

    public const DEFAULT_HARD_CAP = 50000000.0;

    public function __construct(
        private readonly BusinessDaySlaCalculator $slaCalculator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalTimelineRecorder $timelineRecorder,
        private readonly SubmitApprovalAction $submitAction,
        private readonly DecideApprovalAction $decideAction,
        private readonly ResubmitApprovalAction $resubmitAction,
    ) {}

    public function resolveRule(string $tenantId, string $transactionType): ?ApprovalRule
    {
        $normalized = strtoupper(trim($transactionType));
        $canonical = ApprovalRuleRegistry::ruleTypeForSubject($normalized);
        $candidates = array_values(array_unique([$normalized, $canonical]));

        $rules = ApprovalRule::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('transaction_type', $candidates)
            ->get()
            ->keyBy(static fn (ApprovalRule $rule): string => strtoupper((string) $rule->transaction_type));

        if ($rules->has($normalized)) {
            return $rules->get($normalized);
        }

        if ($rules->has($canonical)) {
            return $rules->get($canonical);
        }

        return ApprovalRule::query()
            ->where('tenant_id', $tenantId)
            ->orderBy('transaction_type')
            ->first();
    }

    public function activeDeputyFor(User $user): ?DeputyAssignment
    {
        return DeputyAssignment::query()
            ->where('tenant_id', $user->tenant_id)
            ->where('deputy_user_id', $user->id)
            ->currentlyActive()
            ->orderByDesc('ends_at')
            ->first();
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function submit(Tenant $tenant, User $maker, Branch $branch, array $input, ?string $ipAddress = null): array
    {
        return $this->submitAction->execute($this, $tenant, $maker, $branch, $input, $ipAddress);
    }

    /**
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
        return $this->decideAction->execute($this, $tenant, $actor, $item, $decision, $input, $ipAddress);
    }

    /**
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
        return $this->resubmitAction->execute($this, $tenant, $maker, $item, $input, $ipAddress);
    }

    /**
     * Checks the 5 deterministic Bulk Approve eligibility criteria (PRD 03 §6.3 item 4 & PRD 17 §5.2).
     *
     * @return array{eligible: bool, reason?: string}
     */
    public function evaluateBulkEligibility(ApprovalItem $item, float $managerLimit): array
    {
        if (! in_array($item->status, ['PENDING', 'ESCALATED'], true)) {
            return [
                'eligible' => false,
                'reason' => sprintf('Only active PENDING or ESCALATED items can be bulk approved (current status: %s).', $item->status),
            ];
        }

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

        $exclusionReason = ApprovalRuleRegistry::bulkExclusionReason((string) $item->subject_type);
        if ($exclusionReason !== null) {
            return ['eligible' => false, 'reason' => $exclusionReason];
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

        $governedSubjectTypes = ApprovalRuleRegistry::subjectTypesForRule((string) $rule->transaction_type);

        $affected = ApprovalItem::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('subject_type', $governedSubjectTypes)
            ->where('tier_level', 1)
            ->where('status', 'PENDING')
            ->where('amount', '>', $newLimit)
            ->get();

        $escalatedCount = 0;
        $now = now();

        DB::transaction(function () use ($affected, $tenant, $rule, $actor, $newLimit, $taSlaDays, $now, $ipAddress, &$escalatedCount): void {
            foreach ($affected as $item) {
                $timeline = $this->timelineRecorder->append($item, [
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
                ]);

                $newSlaDue = $this->slaCalculator->addBusinessDays(
                    $tenant,
                    $taSlaDays,
                    $tenant->default_timezone ?: 'Asia/Jakarta',
                    $now,
                );
                $slaThresholds = $this->slaCalculator->computeSlaThresholds($now, $newSlaDue);

                $item->forceFill([
                    'tier_level' => 2,
                    'status' => 'ESCALATED',
                    'rule_code' => RuleCode::MANAGER_LIMIT_EXCEEDED->value,
                    'sla_due_at' => $newSlaDue,
                    'sla_warning_at' => $slaThresholds['sla_warning_at'],
                    'sla_breach_at' => $slaThresholds['sla_breach_at'],
                    'sla_warning_sent_at' => null,
                    'sla_breached_at' => null,
                    'version' => (int) $item->version + 1,
                    'timeline' => $timeline,
                ])->save();

                ApprovalItemUpdatedEvent::dispatch(
                    tenantId: (string) $item->tenant_id,
                    approvalItemId: (string) $item->id,
                    branchId: (string) $item->branch_id,
                    makerUserId: (string) $item->maker_user_id,
                    tierLevel: (int) $item->tier_level,
                    status: (string) $item->status,
                    eventAction: 'ESCALATED',
                    version: (int) $item->version,
                    updatedAt: ($item->updated_at ?? $now)->toIso8601String(),
                );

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
        });

        return $escalatedCount;
    }

    public function hasIndependentBranchManager(string $tenantId, string $branchId, string $excludeUserId): bool
    {
        return DB::table('users')
            ->join('role_user', 'role_user.user_id', '=', 'users.id')
            ->join('roles', 'roles.id', '=', 'role_user.role_id')
            ->where('users.tenant_id', $tenantId)
            ->where('users.branch_id', $branchId)
            ->where('users.status', 'ACTIVE')
            ->where('users.id', '!=', $excludeUserId)
            ->where('roles.code', 'BRANCH_MANAGER')
            ->exists();
    }
}
