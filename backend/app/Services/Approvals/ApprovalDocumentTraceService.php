<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\ApprovalItem;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

final class ApprovalDocumentTraceService extends AbstractDocumentTraceService
{
    public function __construct(
        private readonly ApprovalTraceStepBuilder $stepBuilder,
        private readonly ApprovalTraceCopyResolver $copyResolver,
        ?OperationalAccessGuard $accessGuard = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /**
     * Build a DocumentTraceDto payload for the reusable ErpDocumentTraceWidget motion explainer.
     *
     * @return array<string, mixed>
     */
    public function forApprovalItem(ApprovalItem $item, bool $hasSourceDocument = true): array
    {
        $item->loadMissing([
            'maker:id,full_name,avatar_data_url',
            'decider:id,full_name,avatar_data_url',
            'branch:id,name,code',
        ]);

        $status = strtoupper((string) $item->status);
        $timeline = is_array($item->timeline) ? $item->timeline : [];
        $reference = $item->subject_reference ?: substr($item->id, 0, 8);
        $subjectLabel = $this->humanizeStatus($item->subject_type);
        $sourceHref = $hasSourceDocument ? $this->copyResolver->resolveSourceHref($item) : null;
        $requiresTier2 = $item->tier_level >= 2
            || $status === 'ESCALATED'
            || $item->is_payroll_final
            || $item->requires_single_owner_override;

        $submittedAt = $item->first_submitted_at ?? $item->created_at;
        $escalationEntry = $this->copyResolver->findTimelineEntry($timeline, ['ESCALATE', 'ESCALATED', 'AUTO_ESCALATED']);
        $requestChangesEntry = $this->copyResolver->findTimelineEntry($timeline, ['REQUEST_CHANGES']);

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

        $steps = [
            $this->stepBuilder->buildSubmittedStep($item, $reference, $subjectLabel, $submittedAt, $sourceDocuments),
            ...$this->stepBuilder->buildReviewSteps(
                $item,
                $status,
                $reference,
                $requiresTier2,
                $isOverdue,
                $submittedAt,
                $escalationEntry,
                $requestChangesEntry,
                $approvalDocumentPill,
            ),
            $this->stepBuilder->buildOutcomeStep($item, $status, $reference, $sourceHref, $approvalDocumentPill),
        ];

        return [
            'flow_key' => 'approval_workflow',
            'flow_variant' => 'standard',
            'current_stage_key' => $this->resolveCurrentStageKey($status, $requiresTier2),
            'current_document_id' => $item->id,
            'progress_percent' => $status === 'APPROVED' ? 100 : $this->computeProgressPercent($steps),
            'summary_text' => $this->copyResolver->buildSummaryText($item, $status, $reference, $isOverdue),
            'sla' => $this->buildDocumentSla($item),
            'steps' => $steps,
        ];
    }

    private function resolveCurrentStageKey(string $status, bool $requiresTier2): string
    {
        if (in_array($status, ['APPROVED', 'REJECTED', 'CANCELLED'], true)) {
            return 'outcome';
        }

        return $requiresTier2 ? 'tier_2' : 'tier_1';
    }
}
