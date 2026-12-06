<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use Carbon\CarbonInterface;

final class ApprovalTraceStepBuilder
{
    public function __construct(
        private readonly ApprovalTraceCopyResolver $copyResolver,
    ) {}

    /**
     * @param  list<array<string, mixed>>  $sourceDocuments
     * @return array<string, mixed>
     */
    public function buildSubmittedStep(
        ApprovalItem $item,
        string $reference,
        string $subjectLabel,
        ?CarbonInterface $submittedAt,
        array $sourceDocuments,
    ): array {
        return [
            'key' => 'submitted',
            'icon_key' => 'file-text',
            'label' => 'Submitted',
            'status' => 'completed',
            'status_label' => $item->resubmit_count > 0
                ? sprintf('Resubmitted #%d', $item->resubmit_count)
                : 'Submitted',
            'timestamp' => $submittedAt?->toIso8601String(),
            'actor_name' => $item->maker?->full_name,
            'actor_avatar_data_url' => $item->maker?->avatar_data_url,
            'metric_text' => sprintf('%s · v%d', $this->copyResolver->formatIdr((float) $item->amount), $item->version),
            'explainer_text' => $item->resubmit_count > 0
                ? sprintf(
                    '%s (%s) was submitted by %s and revised %d time(s) for approval review.',
                    $reference,
                    $subjectLabel,
                    $item->maker?->full_name ?? 'Maker',
                    $item->resubmit_count,
                )
                : sprintf(
                    '%s (%s) for %s was submitted into the approval queue by %s.',
                    $reference,
                    $subjectLabel,
                    $this->copyResolver->formatIdr((float) $item->amount),
                    $item->maker?->full_name ?? 'Maker',
                ),
            'is_current_stage' => false,
            'documents' => $sourceDocuments,
            'next_action' => null,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $escalationEntry
     * @param  array<string, mixed>|null  $requestChangesEntry
     * @param  list<array<string, mixed>>  $approvalDocumentPill
     * @return list<array<string, mixed>>
     */
    public function buildReviewSteps(
        ApprovalItem $item,
        string $status,
        string $reference,
        bool $requiresTier2,
        bool $isOverdue,
        ?CarbonInterface $submittedAt,
        ?array $escalationEntry,
        ?array $requestChangesEntry,
        array $approvalDocumentPill,
    ): array {
        if ($requiresTier2) {
            return $this->buildTier2ReviewSteps(
                $item,
                $status,
                $reference,
                $isOverdue,
                $submittedAt,
                $escalationEntry,
                $requestChangesEntry,
                $approvalDocumentPill,
            );
        }

        [$tier1Status, $tier1StatusLabel, $tier1Explainer] = $this->copyResolver->resolveReviewStageState(
            status: $status,
            reference: $reference,
            tierLabel: 'Tier 1 Review',
            approverRoleLabel: 'Branch Manager or Tenant Admin',
            isOverdue: $isOverdue,
            isPaused: $item->sla_paused_at !== null,
            decisionNotes: $item->decision_notes,
        );

        return [[
            'key' => 'tier_1',
            'icon_key' => 'user-check',
            'label' => 'Tier 1 Review',
            'status' => $tier1Status,
            'status_label' => $tier1StatusLabel,
            'timestamp' => $status === 'REQUEST_CHANGES'
                ? ($requestChangesEntry['at'] ?? $item->sla_paused_at?->toIso8601String())
                : $item->decided_at?->toIso8601String(),
            'actor_name' => $status === 'REQUEST_CHANGES'
                ? ($requestChangesEntry['actor_name'] ?? $item->decider?->full_name)
                : $item->decider?->full_name,
            'actor_avatar_data_url' => ($status === 'REQUEST_CHANGES' && ! empty($requestChangesEntry['actor_name']) && $requestChangesEntry['actor_name'] !== $item->decider?->full_name)
                ? null
                : $item->decider?->avatar_data_url,
            'metric_text' => $this->copyResolver->formatReviewMetric($item, $status, $isOverdue),
            'explainer_text' => $tier1Explainer,
            'is_current_stage' => in_array($status, ['PENDING', 'REQUEST_CHANGES'], true),
            'documents' => in_array($status, ['PENDING', 'REQUEST_CHANGES'], true)
                ? $approvalDocumentPill
                : [],
            'next_action' => null,
        ]];
    }

    /**
     * @param  list<array<string, mixed>>  $approvalDocumentPill
     * @return array<string, mixed>
     */
    public function buildOutcomeStep(
        ApprovalItem $item,
        string $status,
        string $reference,
        ?string $sourceHref,
        array $approvalDocumentPill,
    ): array {
        $isTerminal = in_array($status, ['APPROVED', 'REJECTED', 'CANCELLED'], true);
        [$stepStatus, $statusLabel, $explainer] = $this->copyResolver->resolveOutcomeState($item, $status, $reference);

        return [
            'key' => 'outcome',
            'icon_key' => 'file-check',
            'label' => 'Final Decision',
            'status' => $stepStatus,
            'status_label' => $statusLabel,
            'timestamp' => $isTerminal ? $item->decided_at?->toIso8601String() : null,
            'actor_name' => $isTerminal ? $item->decider?->full_name : null,
            'actor_avatar_data_url' => $isTerminal ? $item->decider?->avatar_data_url : null,
            'metric_text' => $isTerminal
                ? $this->copyResolver->humanizeStatus($status)
                : sprintf('Tier %d Pending', $item->tier_level),
            'explainer_text' => $explainer,
            'is_current_stage' => $isTerminal,
            'documents' => $isTerminal ? $approvalDocumentPill : [],
            'next_action' => ($status === 'APPROVED' && $sourceHref !== null)
                ? [
                    'label' => 'Open Document',
                    'href' => $sourceHref,
                ]
                : null,
        ];
    }

    /**
     * @param  array<string, mixed>|null  $escalationEntry
     * @param  array<string, mixed>|null  $requestChangesEntry
     * @param  list<array<string, mixed>>  $approvalDocumentPill
     * @return list<array<string, mixed>>
     */
    private function buildTier2ReviewSteps(
        ApprovalItem $item,
        string $status,
        string $reference,
        bool $isOverdue,
        ?CarbonInterface $submittedAt,
        ?array $escalationEntry,
        ?array $requestChangesEntry,
        array $approvalDocumentPill,
    ): array {
        $tier1GateStep = [
            'key' => 'tier_1',
            'icon_key' => 'user-check',
            'label' => 'Tier 1 Gate',
            'status' => $status === 'CANCELLED' ? 'cancelled' : 'completed',
            'status_label' => $escalationEntry !== null ? 'Escalated' : 'Routed to Tier 2',
            'timestamp' => $escalationEntry['at'] ?? $submittedAt?->toIso8601String(),
            'actor_name' => $escalationEntry['actor_name'] ?? $item->maker?->full_name,
            'actor_avatar_data_url' => (! empty($escalationEntry['actor_name']) && $escalationEntry['actor_name'] !== $item->maker?->full_name)
                ? null
                : $item->maker?->avatar_data_url,
            'metric_text' => $item->rule_code ? $this->copyResolver->humanizeStatus($item->rule_code) : 'Tier 2 Rule',
            'explainer_text' => $escalationEntry !== null
                ? sprintf(
                    '%s was escalated from Tier 1 to Tier 2 oversight%s.',
                    $reference,
                    ! empty($escalationEntry['actor_name']) ? ' by '.$escalationEntry['actor_name'] : '',
                )
                : sprintf(
                    '%s meets Tier 2 governance criteria%s and routes directly to Tenant Admin / Deputy oversight.',
                    $reference,
                    $item->is_payroll_final ? ' (Payroll Final)' : '',
                ),
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];

        [$tier2Status, $tier2StatusLabel, $tier2Explainer] = $this->copyResolver->resolveReviewStageState(
            status: $status,
            reference: $reference,
            tierLabel: 'Tier 2 Oversight',
            approverRoleLabel: $item->requires_single_owner_override
                ? 'Owner / Tenant Admin'
                : 'Tenant Admin or authorized Deputy',
            isOverdue: $isOverdue,
            isPaused: $item->sla_paused_at !== null,
            decisionNotes: $item->decision_notes,
        );

        $tier2Step = [
            'key' => 'tier_2',
            'icon_key' => 'shield-check',
            'label' => 'Tier 2 Oversight',
            'status' => $tier2Status,
            'status_label' => $tier2StatusLabel,
            'timestamp' => $status === 'REQUEST_CHANGES'
                ? ($requestChangesEntry['at'] ?? $item->sla_paused_at?->toIso8601String())
                : $item->decided_at?->toIso8601String(),
            'actor_name' => $status === 'REQUEST_CHANGES'
                ? ($requestChangesEntry['actor_name'] ?? $item->decider?->full_name)
                : $item->decider?->full_name,
            'actor_avatar_data_url' => ($status === 'REQUEST_CHANGES' && ! empty($requestChangesEntry['actor_name']) && $requestChangesEntry['actor_name'] !== $item->decider?->full_name)
                ? null
                : $item->decider?->avatar_data_url,
            'metric_text' => $this->copyResolver->formatReviewMetric($item, $status, $isOverdue),
            'explainer_text' => $tier2Explainer,
            'is_current_stage' => in_array($status, ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'], true),
            'documents' => in_array($status, ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'], true)
                ? $approvalDocumentPill
                : [],
            'next_action' => null,
        ];

        return [$tier1GateStep, $tier2Step];
    }
}
