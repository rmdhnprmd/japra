<?php

declare(strict_types=1);

namespace App\Http\Resources\Approvals;

use App\Models\ApprovalItem;
use App\Models\Tenant;
use App\Models\User;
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
        private readonly bool $isDeputy,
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

        $isBm = ! $this->isTa && ! $this->isDeputy && $this->actor->hasRole('BRANCH_MANAGER');
        $hasApprovalAuthority = $this->isTa || $this->isDeputy || $isBm;
        $canApproveTier = $this->isTa || $this->isDeputy || ($isBm && (int) $item->tier_level === 1);
        $branchMatches = $this->isTa || $this->isDeputy || ($isBm && $this->actor->branch_id === $item->branch_id);
        $isReadOnlyTenant = $this->tenant->status === 'SUSPENDED_READ_ONLY';

        $actorBulkIneligibleReason = match (true) {
            $isReadOnlyTenant => 'Subscription is in read-only mode.',
            ! $hasApprovalAuthority => 'Your role does not have approval authority.',
            ! $branchMatches => 'Item belongs to a different branch.',
            ! $canApproveTier => 'Escalated Tier 2 items require Tenant Admin or Deputy authority.',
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
            'amount' => (float) $item->amount,
            'tier_level' => (int) $item->tier_level,
            'status' => $item->status,
            'rule_code' => $item->rule_code,
            'resubmit_count' => (int) $item->resubmit_count,
            'version' => (int) $item->version,
            'first_submitted_at' => $item->first_submitted_at?->toIso8601String(),
            'cumulative_age_hours' => $cumulativeAgeHours,
            'sla_due_at' => $item->sla_due_at?->toIso8601String(),
            'sla_paused_at' => $item->sla_paused_at?->toIso8601String(),
            'is_overdue' => $isOverdue,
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
                && $branchMatches,
            'can_resubmit' => $isMaker && $item->status === 'REQUEST_CHANGES',
            'subject_details' => $this->subjectDetails,
            'timeline' => is_array($item->timeline) ? $item->timeline : [],
        ];
    }
}

