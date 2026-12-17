<?php

declare(strict_types=1);

namespace App\Http\Resources\Approvals;

use App\Models\ApprovalItem;
use App\Models\DeputyAssignment;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalRuleRegistry;
use App\Services\Shared\Documents\DocumentSlaBuilder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * @property-read ApprovalItem $resource
 */
class ApprovalItemResource extends JsonResource
{
    /**
     * @param  array{eligible: bool, reason?: ?string}  $bulkCheck
     * @param  ?array<string, mixed>  $subjectDetails
     */
    public function __construct(
        ApprovalItem $resource,
        private readonly Tenant $tenant,
        private readonly User $actor,
        private readonly bool $isTa,
        private readonly ?DeputyAssignment $deputy,
        private readonly array $bulkCheck,
        private readonly ?array $subjectDetails = null,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $item = $this->resource;
        $now = Carbon::now();
        $isActive = in_array($item->status, ['PENDING', 'ESCALATED'], true);
        $isOverdue = $isActive && $item->sla_due_at !== null && $item->sla_due_at->isPast() && $item->sla_paused_at === null;

        $isMaker = $item->maker_user_id === $this->actor->id;
        $canSingleOwnerOverride = $this->isTa
            && $isMaker
            && ! $item->is_payroll_final
            && $this->tenant->sod_profile === 'LIGHT'
            && ($this->tenant->single_owner_override_enabled || $item->requires_single_owner_override);
        $canSoloPayrollOwnerApprove = $this->isTa
            && $isMaker
            && $item->is_payroll_final
            && in_array($item->payroll_sub_batch, ['OWNER', 'EXECUTIVE'], true);
        $actionPayload = is_array($item->action_payload) ? $item->action_payload : [];

        $cumulativeAgeHours = $item->first_submitted_at !== null
            ? round($item->first_submitted_at->diffInMinutes($now) / 60, 1)
            : 0.0;

        $isDeputy = ! $this->isTa && $this->deputy !== null;
        $isBm = ! $this->isTa && $this->actor->hasRole('BRANCH_MANAGER');
        $hasApprovalAuthority = $this->isTa || $isDeputy || $isBm;
        $canApproveTier = $this->isTa || $isDeputy || ($isBm && (int) $item->tier_level === 1);
        $branchMatches = $this->isTa || $isDeputy || ($isBm && $this->actor->branch_id === $item->branch_id);
        $isReadOnlyTenant = $this->tenant->status === 'SUSPENDED_READ_ONLY';

        $deputyHomeBranchConflict = $isDeputy
            && $this->actor->branch_id !== null
            && $item->branch_id === $this->actor->branch_id
            && ((int) $item->tier_level === 2 || ! $isBm);
        $deputyPayrollRestricted = $isDeputy
            && $item->is_payroll_final
            && (! $this->deputy->grant_payroll_final || in_array($item->payroll_sub_batch, ['EXECUTIVE', 'OWNER'], true));
        $periodReopenRequiresTa = ! $this->isTa
            && ($item->is_period_reopen || strtoupper((string) $item->subject_type) === 'PERIOD_REOPEN');
        $deputyBankSettlementLocked = $isDeputy
            && ApprovalRuleRegistry::requiresDeputyBankSettlementGrant((string) $item->subject_type)
            && ! $this->deputy->grant_bank_settlement;

        $actorBulkIneligibleReason = match (true) {
            $isReadOnlyTenant => 'Subscription is in read-only mode.',
            ! $hasApprovalAuthority => 'Your role does not have approval authority.',
            ! $branchMatches => 'Item belongs to a different branch.',
            ! $canApproveTier => 'Escalated Tier 2 items require Tenant Admin or Deputy authority.',
            $deputyHomeBranchConflict => 'Deputy Approver cannot approve transactions from their own home branch.',
            $deputyPayrollRestricted => 'Deputy Approver is restricted from this payroll finalization batch.',
            $periodReopenRequiresTa => 'Accounting Period Reopen requires Tenant Admin authorization.',
            $deputyBankSettlementLocked => 'Cash/Bank settlement execution is locked for Deputy Approvers without bank settlement grant.',
            $isMaker => 'Maker cannot bulk-approve own transaction.',
            default => null,
        };

        $bulkIneligibleReason = $this->bulkCheck['reason'] ?? $actorBulkIneligibleReason;
        $bulkEligible = $isActive
            && $this->bulkCheck['eligible']
            && $actorBulkIneligibleReason === null;

        return [
            'id' => $item->id,
            'branch_id' => $item->branch_id,
            'branch_name' => $item->branch?->name,
            'branch_code' => $item->branch?->code,
            'branch_timezone' => $item->branch?->timezone ?? $this->tenant->default_timezone,
            'subject_type' => $item->subject_type,
            'subject_id' => $item->subject_id,
            'subject_reference' => $item->subject_reference,
            'subject_summary' => $item->subject_summary,
            'maker_user_id' => $item->maker_user_id,
            'maker_name' => $item->maker?->full_name ?? 'Unknown',
            'maker_avatar_data_url' => $item->maker?->avatar_data_url,
            'amount' => (float) $item->amount,
            'tier_level' => (int) $item->tier_level,
            'status' => $item->status,
            'rule_code' => $item->rule_code,
            'resubmit_count' => (int) $item->resubmit_count,
            'version' => (int) $item->version,
            'first_submitted_at' => $item->first_submitted_at?->toIso8601String(),
            'cumulative_age_hours' => $cumulativeAgeHours,
            'sla_due_at' => $item->sla_due_at?->toIso8601String(),
            'sla_warning_at' => $item->sla_warning_at?->toIso8601String(),
            'sla_breach_at' => $item->sla_breach_at?->toIso8601String(),
            'sla_warning_sent_at' => $item->sla_warning_sent_at?->toIso8601String(),
            'sla_breached_at' => $item->sla_breached_at?->toIso8601String(),
            'sla_paused_at' => $item->sla_paused_at?->toIso8601String(),
            'is_overdue' => $isOverdue,
            'sla' => (new DocumentSlaBuilder)->fromApprovalItem(
                item: $item,
                fallbackTimezone: $this->tenant->default_timezone,
                now: $now,
            ),
            'decided_by' => $item->decided_by,
            'decided_by_name' => $item->decider?->full_name,
            'decided_at' => $item->decided_at?->toIso8601String(),
            'decision_notes' => $item->decision_notes,
            'has_anomaly_flag' => (bool) $item->has_anomaly_flag,
            'requires_single_owner_override' => (bool) $item->requires_single_owner_override || $canSingleOwnerOverride,
            'is_payroll_final' => (bool) $item->is_payroll_final,
            'payroll_sub_batch' => $item->payroll_sub_batch,
            'is_period_reopen' => (bool) $item->is_period_reopen,
            'auditor_oversight' => $item->is_payroll_final && ! empty($actionPayload['requires_auditor_oversight']) ? [
                'requires_auditor_oversight' => true,
                'auditor_challenge_expires_at' => $actionPayload['auditor_challenge_expires_at'] ?? null,
                'dev_auditor_token' => $actionPayload['dev_auditor_token'] ?? null,
            ] : null,
            'bulk_eligible' => $bulkEligible,
            'bulk_ineligible_reason' => $bulkEligible ? null : $bulkIneligibleReason,
            'is_maker' => $isMaker,
            'can_approve' => $isActive
                && ! $isReadOnlyTenant
                && (! $isMaker || $canSingleOwnerOverride || $canSoloPayrollOwnerApprove)
                && $hasApprovalAuthority
                && $canApproveTier
                && $branchMatches
                && ! $deputyHomeBranchConflict
                && ! $deputyPayrollRestricted
                && ! $periodReopenRequiresTa
                && ! $deputyBankSettlementLocked,
            'can_resubmit' => $isMaker && $item->status === 'REQUEST_CHANGES',
            'subject_details' => $this->subjectDetails,
            'timeline' => is_array($item->timeline) ? $item->timeline : [],
        ];
    }
}
