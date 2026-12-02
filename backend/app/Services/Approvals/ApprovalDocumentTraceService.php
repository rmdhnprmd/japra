<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Services\Shared\Documents\AbstractDocumentTraceService;

final class ApprovalDocumentTraceService extends AbstractDocumentTraceService
{
    /**
     * Build a DocumentTraceDto payload for the reusable ErpDocumentTraceWidget motion explainer.
     *
     * @return array<string, mixed>
     */
    public function forApprovalItem(ApprovalItem $item): array
    {
        $item->loadMissing([
            'maker:id,full_name',
            'decider:id,full_name',
            'branch:id,name,code',
        ]);

        $status = strtoupper((string) $item->status);
        $timeline = is_array($item->timeline) ? $item->timeline : [];
        $reference = $item->subject_reference ?: substr($item->id, 0, 8);
        $subjectLabel = $this->humanizeStatus($item->subject_type);
        $sourceHref = $this->resolveSourceHref($item);
        $requiresTier2 = $item->tier_level >= 2
            || $status === 'ESCALATED'
            || $item->is_payroll_final
            || $item->requires_single_owner_override;

        $submittedAt = $item->first_submitted_at ?? $item->created_at;
        $escalationEntry = $this->findTimelineEntry($timeline, ['ESCALATE', 'ESCALATED', 'AUTO_ESCALATED']);
        $requestChangesEntry = $this->findTimelineEntry($timeline, ['REQUEST_CHANGES']);

        $isOverdue = $item->sla_due_at !== null
            && $item->sla_paused_at === null
            && in_array($status, ['PENDING', 'ESCALATED'], true)
            && $item->sla_due_at->isPast();

        $sourceDocuments = $sourceHref !== null
            ? [[
                'id' => (string) $item->subject_id,
                'number' => $reference,
                'status' => $status,
                'href' => $sourceHref,
                'is_current' => false,
                'meta' => $this->formatShortDate($submittedAt),
            ]]
            : [];

        $approvalDocumentPill = [[
            'id' => $item->id,
            'number' => $reference,
            'status' => $status,
            'href' => '/approvals/'.$item->id,
            'is_current' => true,
            'meta' => sprintf('Tier %d · v%d', $item->tier_level, $item->version),
        ]];

        // Stage 1: Submission
        $submittedStep = [
            'key' => 'submitted',
            'icon_key' => 'file-text',
            'label' => 'Submitted',
            'status' => 'completed',
            'status_label' => $item->resubmit_count > 0
                ? sprintf('Resubmitted #%d', $item->resubmit_count)
                : 'Submitted',
            'timestamp' => $submittedAt?->toIso8601String(),
            'actor_name' => $item->maker?->full_name,
            'metric_text' => sprintf('%s · v%d', $this->formatIdr((float) $item->amount), $item->version),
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
                    $this->formatIdr((float) $item->amount),
                    $item->maker?->full_name ?? 'Maker',
                ),
            'is_current_stage' => false,
            'documents' => $sourceDocuments,
            'next_action' => null,
        ];

        $steps = [$submittedStep];

        if ($requiresTier2) {
            // Stage 2 (Tier 2 path): Tier 1 Gate
            $tier1Status = $status === 'CANCELLED' ? 'cancelled' : 'completed';
            $tier1Label = $escalationEntry !== null ? 'Escalated' : 'Routed to Tier 2';
            $steps[] = [
                'key' => 'tier_1',
                'icon_key' => 'user-check',
                'label' => 'Tier 1 Gate',
                'status' => $tier1Status,
                'status_label' => $tier1Label,
                'timestamp' => $escalationEntry['at'] ?? $submittedAt?->toIso8601String(),
                'actor_name' => $escalationEntry['actor_name'] ?? $item->maker?->full_name,
                'metric_text' => $item->rule_code ? $this->humanizeStatus($item->rule_code) : 'Tier 2 Rule',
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

            // Stage 3 (Tier 2 path): Tier 2 Oversight
            [$tier2Status, $tier2StatusLabel, $tier2Explainer] = $this->resolveReviewStageState(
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

            $steps[] = [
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
                'metric_text' => $this->formatReviewMetric($item, $status, $isOverdue),
                'explainer_text' => $tier2Explainer,
                'is_current_stage' => in_array($status, ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'], true),
                'documents' => in_array($status, ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'], true)
                    ? $approvalDocumentPill
                    : [],
                'next_action' => null,
            ];
        } else {
            // Stage 2 (Standard Tier 1 path): Tier 1 Review
            [$tier1Status, $tier1StatusLabel, $tier1Explainer] = $this->resolveReviewStageState(
                status: $status,
                reference: $reference,
                tierLabel: 'Tier 1 Review',
                approverRoleLabel: 'Branch Manager or Tenant Admin',
                isOverdue: $isOverdue,
                isPaused: $item->sla_paused_at !== null,
                decisionNotes: $item->decision_notes,
            );

            $steps[] = [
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
                'metric_text' => $this->formatReviewMetric($item, $status, $isOverdue),
                'explainer_text' => $tier1Explainer,
                'is_current_stage' => in_array($status, ['PENDING', 'REQUEST_CHANGES'], true),
                'documents' => in_array($status, ['PENDING', 'REQUEST_CHANGES'], true)
                    ? $approvalDocumentPill
                    : [],
                'next_action' => null,
            ];
        }

        // Final Stage: Decision Outcome
        $outcomeStep = $this->buildOutcomeStep($item, $status, $reference, $sourceHref, $approvalDocumentPill);
        $steps[] = $outcomeStep;

        $currentStageKey = $this->resolveCurrentStageKey($status, $requiresTier2);
        $progressPercent = $status === 'APPROVED'
            ? 100
            : $this->computeProgressPercent($steps);

        return [
            'flow_key' => 'approval_workflow',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $item->id,
            'progress_percent' => $progressPercent,
            'summary_text' => $this->buildSummaryText($item, $status, $reference, $isOverdue),
            'steps' => $steps,
        ];
    }

    /**
     * @return array{0: string, 1: string, 2: string}
     */
    private function resolveReviewStageState(
        string $status,
        string $reference,
        string $tierLabel,
        string $approverRoleLabel,
        bool $isOverdue,
        bool $isPaused,
        ?string $decisionNotes,
    ): array {
        return match ($status) {
            'APPROVED' => [
                'completed',
                'Approved',
                sprintf('%s passed %s and was approved for execution.', $reference, $tierLabel),
            ],
            'REJECTED' => [
                'completed',
                'Reviewed',
                sprintf(
                    '%s was reviewed during %s and rejected%s.',
                    $reference,
                    $tierLabel,
                    $decisionNotes ? ': '.$decisionNotes : '',
                ),
            ],
            'CANCELLED' => [
                'cancelled',
                'Cancelled',
                sprintf('%s was cancelled before %s completed.', $reference, $tierLabel),
            ],
            'REQUEST_CHANGES' => [
                'warning',
                'Changes Requested',
                sprintf(
                    'Changes were requested on %s during %s%s. SLA timer is paused until the maker resubmits.',
                    $reference,
                    $tierLabel,
                    $decisionNotes ? ' ("'.$decisionNotes.'")' : '',
                ),
            ],
            'ESCALATED' => [
                'active',
                $isOverdue ? 'Escalated · Overdue' : 'Escalated',
                sprintf(
                    '%s is awaiting %s by %s%s.',
                    $reference,
                    $tierLabel,
                    $approverRoleLabel,
                    $isOverdue ? ' (SLA target exceeded)' : '',
                ),
            ],
            default => [
                'active',
                $isPaused ? 'SLA Paused' : ($isOverdue ? 'Overdue' : 'In Review'),
                sprintf(
                    '%s is currently in %s awaiting decision from %s%s.',
                    $reference,
                    $tierLabel,
                    $approverRoleLabel,
                    $isOverdue ? ' (SLA target exceeded)' : '',
                ),
            ],
        };
    }

    /**
     * @param  list<array<string, mixed>>  $approvalDocumentPill
     * @return array<string, mixed>
     */
    private function buildOutcomeStep(
        ApprovalItem $item,
        string $status,
        string $reference,
        ?string $sourceHref,
        array $approvalDocumentPill,
    ): array {
        $isTerminal = in_array($status, ['APPROVED', 'REJECTED', 'CANCELLED'], true);

        [$stepStatus, $statusLabel, $explainer] = match ($status) {
            'APPROVED' => [
                'completed',
                'Approved',
                sprintf(
                    '%s was approved%s%s.',
                    $reference,
                    $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
                    $item->decision_notes ? ' — '.$item->decision_notes : '',
                ),
            ],
            'REJECTED' => [
                'cancelled',
                'Rejected',
                sprintf(
                    '%s was rejected%s%s.',
                    $reference,
                    $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
                    $item->decision_notes ? ' — '.$item->decision_notes : '',
                ),
            ],
            'CANCELLED' => [
                'cancelled',
                'Cancelled',
                sprintf('%s approval request was cancelled.', $reference),
            ],
            default => [
                'pending',
                'Awaiting Decision',
                sprintf(
                    'Final decision will be recorded once %s is approved or rejected by an authorized approver.',
                    $reference,
                ),
            ],
        };

        return [
            'key' => 'outcome',
            'icon_key' => 'file-check',
            'label' => 'Final Decision',
            'status' => $stepStatus,
            'status_label' => $statusLabel,
            'timestamp' => $isTerminal ? $item->decided_at?->toIso8601String() : null,
            'actor_name' => $isTerminal ? $item->decider?->full_name : null,
            'metric_text' => $isTerminal
                ? $this->humanizeStatus($status)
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

    private function resolveCurrentStageKey(string $status, bool $requiresTier2): string
    {
        if (in_array($status, ['APPROVED', 'REJECTED', 'CANCELLED'], true)) {
            return 'outcome';
        }

        return $requiresTier2 ? 'tier_2' : 'tier_1';
    }

    private function formatReviewMetric(ApprovalItem $item, string $status, bool $isOverdue): string
    {
        if ($item->sla_paused_at !== null && $status === 'REQUEST_CHANGES') {
            return 'SLA Paused';
        }

        if (in_array($status, ['PENDING', 'ESCALATED'], true)) {
            return $isOverdue
                ? sprintf('Tier %d · Overdue', $item->tier_level)
                : sprintf('Tier %d · Within SLA', $item->tier_level);
        }

        return sprintf('Tier %d · v%d', $item->tier_level, $item->version);
    }

    private function buildSummaryText(
        ApprovalItem $item,
        string $status,
        string $reference,
        bool $isOverdue,
    ): string {
        return match ($status) {
            'APPROVED' => sprintf(
                '%s approved%s. All required approval gates are complete.',
                $reference,
                $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
            ),
            'REJECTED' => sprintf(
                '%s rejected%s.',
                $reference,
                $item->decider?->full_name ? ' by '.$item->decider->full_name : '',
            ),
            'CANCELLED' => sprintf('%s approval workflow was cancelled.', $reference),
            'REQUEST_CHANGES' => sprintf(
                '%s returned to maker for revision (resubmit count: %d).',
                $reference,
                $item->resubmit_count,
            ),
            'ESCALATED' => sprintf(
                '%s escalated to Tier 2 oversight%s.',
                $reference,
                $isOverdue ? ' and past SLA target' : '',
            ),
            default => sprintf(
                '%s is awaiting Tier %d approval%s.',
                $reference,
                $item->tier_level,
                $isOverdue ? ' (SLA overdue)' : '',
            ),
        };
    }

    private function resolveSourceHref(ApprovalItem $item): ?string
    {
        if (! $item->subject_id) {
            return null;
        }

        return match (strtoupper((string) $item->subject_type)) {
            'SO', 'SALES_ORDER' => '/sales/orders/'.$item->subject_id,
            'PO', 'PURCHASE_ORDER' => '/purchasing/orders/'.$item->subject_id,
            'SUPPLIER_BILL' => '/purchasing/bills/'.$item->subject_id,
            'CREDIT_NOTE' => '/sales/credit-notes/'.$item->subject_id,
            default => null,
        };
    }

    /**
     * @param  array<int, mixed>  $timeline
     * @param  list<string>  $actions
     * @return array<string, mixed>|null
     */
    private function findTimelineEntry(array $timeline, array $actions): ?array
    {
        for ($i = count($timeline) - 1; $i >= 0; $i--) {
            $entry = $timeline[$i];
            if (! is_array($entry)) {
                continue;
            }
            $action = strtoupper((string) ($entry['action'] ?? ''));
            if (in_array($action, $actions, true)) {
                return $entry;
            }
        }

        return null;
    }
}
