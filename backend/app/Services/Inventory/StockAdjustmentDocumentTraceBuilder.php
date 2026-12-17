<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\JournalEntry;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds canonical DocumentTraceDto timelines for Stock Adjustments.
 */
final class StockAdjustmentDocumentTraceBuilder extends AbstractInventoryDocumentTraceBuilder
{
    /** @return array<string, mixed> */
    public function build(StockAdjustment $adjustment, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        if ($adjustment->exists) {
            $adjustment->loadMissing([
                'branch:id,code,name,timezone',
                'creator:id,full_name,avatar_data_url',
                'approver:id,full_name,avatar_data_url',
                'lines',
            ]);
        }

        $tenant = $adjustment->exists ? $this->resolveTenantModel($adjustment->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $adjustment->relationLoaded('branch') ? $adjustment->branch?->timezone : null,
            $tenant?->default_timezone,
        );

        $approval = null;
        $journal = null;
        $activeApprovals = [];

        if ($adjustment->exists) {
            $approval = $this->loadLatestApproval($adjustment->tenant_id, 'STOCK_ADJUSTMENT', $adjustment->id);
            $journal = JournalEntry::query()
                ->where('tenant_id', $adjustment->tenant_id)
                ->where('source_type', 'STOCK_ADJUSTMENT')
                ->where('source_id', $adjustment->id)
                ->orderByDesc('created_at')
                ->first(['id', 'journal_number', 'source_type', 'status', 'posting_date', 'created_at']);

            if ($tenant instanceof Tenant) {
                $activeApprovals = $this->hydrateActiveApprovals(
                    $tenant,
                    'STOCK_ADJUSTMENT',
                    $adjustment->id,
                    $approval,
                    $adjustment->status === 'PENDING_APPROVAL',
                );
            }
        }

        $lineCount = $adjustment->lines->count();
        $totalValueImpact = (float) $adjustment->total_value_impact;
        $branchName = $adjustment->branch?->name ?? 'Branch';

        $currentStageKey = match ($adjustment->status) {
            'DRAFT', 'CANCELLED' => 'draft',
            'PENDING_APPROVAL' => 'approval',
            default => 'posting',
        };

        $steps = [
            $this->buildDraftStep($adjustment, $branchName, $lineCount, $totalValueImpact, $approval, $tenant, $resolvedActor, $timezone, $currentStageKey === 'draft'),
            $this->buildApprovalStep($adjustment, $branchName, $lineCount, $totalValueImpact, $approval, $tenant, $resolvedActor, $activeApprovals, $currentStageKey === 'approval'),
            $this->buildPostingStep($adjustment, $branchName, $lineCount, $totalValueImpact, $approval, $journal, $currentStageKey === 'posting'),
        ];

        return [
            'flow_key' => 'inventory_stock_adjustment',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $adjustment->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s · %s · %d %s · %s',
                $branchName,
                $adjustment->reason_code,
                $lineCount,
                $lineCount === 1 ? 'SKU' : 'SKUs',
                $this->humanizeStatus($adjustment->status),
            ),
            'sla' => $this->buildDocumentSla($approval, $timezone),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildDraftStep(
        StockAdjustment $adjustment,
        string $branchName,
        int $lineCount,
        float $totalValueImpact,
        ?ApprovalItem $approval,
        ?Tenant $tenant,
        ?User $actor,
        string $timezone,
        bool $isCurrentStage,
    ): array {
        $skuLabel = $lineCount === 1 ? 'SKU' : 'SKUs';
        $changesRequested = $adjustment->status === 'DRAFT' && $approval?->status === 'REQUEST_CHANGES';

        if ($adjustment->status === 'DRAFT') {
            $status = 'active';
            $statusLabel = $changesRequested ? 'Changes Requested' : 'Draft Ready';
            $metricText = sprintf('%d %s · %s', $lineCount, $skuLabel, $this->formatIdr(abs($totalValueImpact)));
            $explainer = $changesRequested
                ? sprintf('Approver requested changes at %s; revise quantities before re-submitting.', $branchName)
                : sprintf('Draft adjustment (%s) prepared at %s; submit for approval to post.', $adjustment->reason_code, $branchName);
        } elseif ($adjustment->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Cancelled';
            $metricText = sprintf('%d %s', $lineCount, $skuLabel);
            $explainer = sprintf('Stock adjustment at %s was cancelled.', $branchName);
        } else {
            $status = 'completed';
            $statusLabel = 'Submitted';
            $metricText = sprintf('%d %s · %s', $lineCount, $skuLabel, $this->formatIdr(abs($totalValueImpact)));
            $explainer = sprintf('%s submitted from %s (%s).', $adjustment->adjustment_number, $branchName, $adjustment->reason_code);
        }

        $step = [
            'key' => 'draft',
            'icon_key' => 'clipboard-list',
            'label' => 'Adjustment Draft',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => ($adjustment->submitted_at ?? $adjustment->created_at)?->toIso8601String(),
            'actor_name' => $adjustment->creator?->full_name,
            'actor_avatar_data_url' => $adjustment->creator?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $adjustment->id,
                'number' => $adjustment->adjustment_number,
                'status' => $adjustment->status,
                'href' => '/inventory/adjustments/'.$adjustment->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($adjustment->adjustment_date ?? $adjustment->created_at, $timezone),
            ]],
            'next_action' => null,
        ];

        if ($adjustment->status === 'DRAFT' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveStockAdjustmentDraftStage($tenant, $adjustment, $actor);
            $step = $this->attachResponsibilityAndReminder($step, $tenant, 'STOCK_ADJUSTMENT', $adjustment->id, 'draft', $actor, $responsibility);
        }

        return $step;
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildApprovalStep(
        StockAdjustment $adjustment,
        string $branchName,
        int $lineCount,
        float $totalValueImpact,
        ?ApprovalItem $approval,
        ?Tenant $tenant,
        ?User $actor,
        array $activeApprovals,
        bool $isCurrentStage,
    ): array {
        if ($adjustment->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = $approval?->status === 'REJECTED' ? 'Rejected' : 'Cancelled';
            $metricText = $approval instanceof ApprovalItem ? 'Tier '.max(1, (int) $approval->tier_level) : null;
            $explainer = $approval?->status === 'REJECTED'
                ? sprintf('Stock adjustment rejected%s.', $approval->decision_notes ? ': '.$approval->decision_notes : '')
                : 'Stock adjustment was cancelled prior to approval.';
        } elseif ($adjustment->status === 'DRAFT') {
            $changesRequested = $approval?->status === 'REQUEST_CHANGES';
            $status = $changesRequested ? 'warning' : 'pending';
            $statusLabel = $changesRequested ? 'Changes Requested' : 'Awaiting Submission';
            $metricText = $this->formatIdr(abs($totalValueImpact));
            $explainer = $changesRequested
                ? ($approval?->decision_notes ? 'Changes requested: '.$approval->decision_notes : 'Returned to maker for revision.')
                : sprintf('Will route for governance approval once %s submits.', $branchName);
        } elseif ($adjustment->status === 'PENDING_APPROVAL') {
            $status = 'active';
            $statusLabel = $approval?->status === 'ESCALATED' ? 'Escalated' : 'Pending Approval';
            $metricText = $approval instanceof ApprovalItem
                ? 'Tier '.max(1, (int) $approval->tier_level).' · '.$lineCount.' SKUs'
                : $lineCount.' SKUs';
            $explainer = sprintf('Awaiting governance approval before STOCK_ADJ movements and GL entries post at %s.', $branchName);
        } else {
            $status = 'completed';
            $statusLabel = 'Approved';
            $metricText = $approval instanceof ApprovalItem ? 'Tier '.max(1, (int) $approval->tier_level) : 'Approved';
            $explainer = sprintf('Governance approval cleared for %s stock adjustment posting.', $branchName);
        }

        $documents = $approval instanceof ApprovalItem
            ? [$this->buildApprovalDocumentPill($approval, 'Tier '.max(1, (int) $approval->tier_level))]
            : [];

        $step = [
            'key' => 'approval',
            'icon_key' => 'shield-check',
            'label' => 'Governance Approval',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $approval?->decided_at?->toIso8601String() ?? $approval?->created_at?->toIso8601String(),
            'actor_name' => $approval?->decider?->full_name ?? $adjustment->approver?->full_name,
            'actor_avatar_data_url' => $approval?->decider?->avatar_data_url ?? $adjustment->approver?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => $status === 'active' && $approval instanceof ApprovalItem
                ? ['label' => 'Review Approval', 'href' => '/approvals/'.$approval->id]
                : null,
        ];

        if ($status === 'active' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveStockAdjustmentApprovalStage($tenant, $adjustment, $actor, $activeApprovals);
            $step = $this->attachResponsibilityAndReminder($step, $tenant, 'STOCK_ADJUSTMENT', $adjustment->id, 'approval', $actor, $responsibility);
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildPostingStep(
        StockAdjustment $adjustment,
        string $branchName,
        int $lineCount,
        float $totalValueImpact,
        ?ApprovalItem $approval,
        ?JournalEntry $journal,
        bool $isCurrentStage,
    ): array {
        if ($adjustment->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Not Posted';
            $metricText = null;
            $explainer = 'Stock movements and GL entries were not posted.';
        } elseif ($adjustment->status === 'APPROVED') {
            $status = 'completed';
            $statusLabel = 'Posted';
            $signedValue = ($totalValueImpact > 0 ? '+' : '-').$this->formatIdr(abs($totalValueImpact));
            $metricText = sprintf('%s · %d SKUs', $signedValue, $lineCount);
            $explainer = sprintf('STOCK_ADJ ledger movements and balanced GL entry posted at %s.', $branchName);
        } else {
            $status = 'pending';
            $statusLabel = 'Pending Approval';
            $metricText = null;
            $explainer = sprintf('STOCK_ADJ movements and GL entry will post at %s upon approval.', $branchName);
        }

        $documents = $adjustment->status === 'APPROVED' && $journal instanceof JournalEntry
            ? [$this->buildJournalDocumentPill($journal, 'Adjustment GL')]
            : [];

        return [
            'key' => 'posting',
            'icon_key' => 'landmark',
            'label' => 'Ledger & GL Posted',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $adjustment->status === 'APPROVED'
                ? ($journal?->created_at?->toIso8601String() ?? $adjustment->approved_at?->toIso8601String())
                : null,
            'actor_name' => $adjustment->status === 'APPROVED'
                ? ($adjustment->approver?->full_name ?? $approval?->decider?->full_name)
                : null,
            'actor_avatar_data_url' => $adjustment->status === 'APPROVED'
                ? ($adjustment->approver?->avatar_data_url ?? $approval?->decider?->avatar_data_url)
                : null,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => null,
        ];
    }
}
