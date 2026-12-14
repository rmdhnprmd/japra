<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\JournalEntry;
use App\Models\StockOpname;
use App\Models\StockOpnameLine;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds canonical DocumentTraceDto timelines for Stock Opnames.
 */
final class StockOpnameDocumentTraceBuilder extends AbstractInventoryDocumentTraceBuilder
{
    /** @return array<string, mixed> */
    public function build(StockOpname $opname, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        if ($opname->exists) {
            $opname->loadMissing([
                'branch:id,code,name,timezone',
                'creator:id,full_name,avatar_data_url',
                'approver:id,full_name,avatar_data_url',
                'lines',
            ]);
        }

        $tenant = $opname->exists ? $this->resolveTenantModel($opname->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $opname->relationLoaded('branch') ? $opname->branch?->timezone : null,
            $tenant?->default_timezone,
        );

        $approval = null;
        $journal = null;
        $activeApprovals = [];

        if ($opname->exists) {
            $approval = $this->loadLatestApproval($opname->tenant_id, 'STOCK_OPNAME', $opname->id);

            $journal = JournalEntry::query()
                ->where('tenant_id', $opname->tenant_id)
                ->where('source_type', 'STOCK_OPNAME')
                ->where('source_id', $opname->id)
                ->orderByDesc('created_at')
                ->first(['id', 'journal_number', 'source_type', 'status', 'posting_date', 'created_at']);

            if ($tenant instanceof Tenant) {
                $activeApprovals = $this->hydrateActiveApprovals(
                    $tenant,
                    'STOCK_OPNAME',
                    $opname->id,
                    $approval,
                    $opname->status === 'PENDING_APPROVAL',
                );
            }
        }

        $lineCount = $opname->lines->count();
        $varianceCount = $opname->lines->filter(
            static fn (StockOpnameLine $l): bool => abs((float) $l->adjustment_variance) >= 0.0001,
        )->count();
        $netVarianceValue = (float) $opname->lines->sum(
            static fn (StockOpnameLine $l): float => (float) $l->adjustment_variance * (float) $l->unit_cost_snapshot,
        );
        $absVarianceValue = (float) $opname->lines->sum(
            static fn (StockOpnameLine $l): float => abs((float) $l->adjustment_variance * (float) $l->unit_cost_snapshot),
        );

        $branchName = $opname->branch?->name ?? 'Branch';

        $currentStageKey = match ($opname->status) {
            'IN_PROGRESS', 'CANCELLED' => 'count',
            'PENDING_APPROVAL', 'REJECTED' => 'approval',
            default => 'posting',
        };

        $steps = [
            $this->buildCountStep(
                opname: $opname,
                branchName: $branchName,
                lineCount: $lineCount,
                varianceCount: $varianceCount,
                absVarianceValue: $absVarianceValue,
                approval: $approval,
                tenant: $tenant,
                actor: $resolvedActor,
                timezone: $timezone,
                isCurrentStage: $currentStageKey === 'count',
            ),
            $this->buildApprovalStep(
                opname: $opname,
                branchName: $branchName,
                lineCount: $lineCount,
                varianceCount: $varianceCount,
                absVarianceValue: $absVarianceValue,
                approval: $approval,
                tenant: $tenant,
                actor: $resolvedActor,
                activeApprovals: $activeApprovals,
                isCurrentStage: $currentStageKey === 'approval',
            ),
            $this->buildPostingStep(
                opname: $opname,
                branchName: $branchName,
                varianceCount: $varianceCount,
                netVarianceValue: $netVarianceValue,
                approval: $approval,
                journal: $journal,
                isCurrentStage: $currentStageKey === 'posting',
            ),
        ];

        $skuSummary = sprintf('%d %s', $lineCount, $lineCount === 1 ? 'SKU' : 'SKUs');

        return [
            'flow_key' => 'inventory_stock_opname',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $opname->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf('%s · %s · %s', $branchName, $skuSummary, $this->humanizeStatus($opname->status)),
            'sla' => $this->buildDocumentSla($approval, $timezone),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildCountStep(
        StockOpname $opname,
        string $branchName,
        int $lineCount,
        int $varianceCount,
        float $absVarianceValue,
        ?ApprovalItem $approval,
        ?Tenant $tenant,
        ?User $actor,
        string $timezone,
        bool $isCurrentStage,
    ): array {
        $skuLabel = $lineCount === 1 ? 'SKU' : 'SKUs';
        $changesRequested = $opname->status === 'IN_PROGRESS' && $approval?->status === 'REQUEST_CHANGES';

        if ($opname->status === 'IN_PROGRESS') {
            $status = 'active';
            $statusLabel = $changesRequested
                ? 'Changes Requested'
                : ($lineCount > 0 ? 'Ready to Submit' : 'In Progress');
            $metricText = $lineCount > 0
                ? sprintf('%d %s · %d variances', $lineCount, $skuLabel, $varianceCount)
                : '0 SKUs counted';
            $explainer = $changesRequested
                ? sprintf('Approver requested changes at %s; recount or update lines before re-submitting.', $branchName)
                : ($lineCount > 0
                    ? sprintf('%d %s recorded at %s; ready to submit for variance approval.', $lineCount, $skuLabel, $branchName)
                    : sprintf('Physical count session opened at %s; record counted SKUs to proceed.', $branchName));
        } elseif ($opname->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Cancelled';
            $metricText = sprintf('%d %s recorded', $lineCount, $skuLabel);
            $explainer = sprintf('Stock opname session at %s was cancelled before submission.', $branchName);
        } else {
            $status = 'completed';
            $statusLabel = 'Submitted';
            $metricText = $absVarianceValue > 0.0
                ? sprintf('%d %s · %s abs variance', $lineCount, $skuLabel, $this->formatIdr($absVarianceValue))
                : sprintf('%d %s counted', $lineCount, $skuLabel);
            $explainer = sprintf('%s submitted physical count (%d %s) from %s for review.', $opname->opname_number, $lineCount, $skuLabel, $branchName);
        }

        $timestamp = $opname->status === 'IN_PROGRESS' || $opname->status === 'CANCELLED'
            ? ($opname->started_at ?? $opname->created_at)
            : ($opname->submitted_at ?? $opname->started_at ?? $opname->created_at);

        $step = [
            'key' => 'count',
            'icon_key' => 'scale',
            'label' => 'Physical Count',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $timestamp?->toIso8601String(),
            'actor_name' => $opname->creator?->full_name,
            'actor_avatar_data_url' => $opname->creator?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $opname->id,
                'number' => $opname->opname_number,
                'status' => $opname->status,
                'href' => '/inventory/opnames/'.$opname->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($opname->started_at ?? $opname->created_at, $timezone),
            ]],
            'next_action' => null,
        ];

        if ($opname->status === 'IN_PROGRESS' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveStockOpnameCountStage(
                $tenant,
                $opname,
                $actor,
            );
            $step = $this->attachResponsibilityAndReminder(
                $step,
                $tenant,
                'STOCK_OPNAME',
                $opname->id,
                'count',
                $actor,
                $responsibility,
            );
        }

        return $step;
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildApprovalStep(
        StockOpname $opname,
        string $branchName,
        int $lineCount,
        int $varianceCount,
        float $absVarianceValue,
        ?ApprovalItem $approval,
        ?Tenant $tenant,
        ?User $actor,
        array $activeApprovals,
        bool $isCurrentStage,
    ): array {
        if ($opname->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Cancelled';
            $metricText = null;
            $explainer = 'Stock opname was cancelled prior to approval.';
        } elseif ($opname->status === 'IN_PROGRESS') {
            $changesRequested = $approval?->status === 'REQUEST_CHANGES';
            $status = $changesRequested ? 'warning' : 'pending';
            $statusLabel = $changesRequested ? 'Changes Requested' : 'Awaiting Submission';
            $metricText = $absVarianceValue > 0.0 ? $this->formatIdr($absVarianceValue).' abs variance' : null;
            $explainer = $changesRequested
                ? ($approval?->decision_notes
                    ? sprintf('Changes requested: %s', $approval->decision_notes)
                    : 'Approver returned this opname to physical count for revisions.')
                : sprintf('Will route for governance approval once %s submits physical counts.', $branchName);
        } elseif ($opname->status === 'PENDING_APPROVAL') {
            $status = 'active';
            $statusLabel = $approval?->status === 'ESCALATED' ? 'Escalated' : 'Pending Approval';
            $metricText = $approval instanceof ApprovalItem
                ? 'Tier '.max(1, (int) $approval->tier_level).' · '.$varianceCount.' variances'
                : sprintf('%d %s · %d variances', $lineCount, $lineCount === 1 ? 'SKU' : 'SKUs', $varianceCount);
            $explainer = sprintf(
                'Awaiting governance approval before %s inventory adjustments and GL journals can post.',
                $branchName,
            );
        } elseif ($opname->status === 'REJECTED') {
            $status = 'cancelled';
            $statusLabel = 'Rejected';
            $metricText = $approval instanceof ApprovalItem ? 'Tier '.max(1, (int) $approval->tier_level) : null;
            $explainer = $approval?->decision_notes
                ? sprintf('Opname variance approval rejected: %s', $approval->decision_notes)
                : 'Stock opname variance approval was rejected.';
        } else {
            $status = 'completed';
            $statusLabel = 'Approved';
            $metricText = $approval instanceof ApprovalItem ? 'Tier '.max(1, (int) $approval->tier_level) : 'Approved';
            $explainer = sprintf('Governance approval cleared for %s stock adjustment posting.', $branchName);
        }

        $documents = [];
        if ($approval instanceof ApprovalItem) {
            $documents[] = $this->buildApprovalDocumentPill($approval, 'Tier '.max(1, (int) $approval->tier_level));
        }

        $nextAction = $status === 'active' && $approval instanceof ApprovalItem
            ? ['label' => 'Review Approval', 'href' => '/approvals/'.$approval->id]
            : null;

        $step = [
            'key' => 'approval',
            'icon_key' => 'shield-check',
            'label' => 'Variance Approval',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $approval?->decided_at?->toIso8601String() ?? $approval?->created_at?->toIso8601String(),
            'actor_name' => $approval?->decider?->full_name ?? $opname->approver?->full_name,
            'actor_avatar_data_url' => $approval?->decider?->avatar_data_url ?? $opname->approver?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => $nextAction,
        ];

        if ($status === 'active' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveStockOpnameApprovalStage(
                $tenant,
                $opname,
                $actor,
                $activeApprovals,
            );
            $step = $this->attachResponsibilityAndReminder(
                $step,
                $tenant,
                'STOCK_OPNAME',
                $opname->id,
                'approval',
                $actor,
                $responsibility,
            );
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildPostingStep(
        StockOpname $opname,
        string $branchName,
        int $varianceCount,
        float $netVarianceValue,
        ?ApprovalItem $approval,
        ?JournalEntry $journal,
        bool $isCurrentStage,
    ): array {
        if (in_array($opname->status, ['CANCELLED', 'REJECTED'], true)) {
            $status = 'cancelled';
            $statusLabel = $opname->status === 'REJECTED' ? 'Not Posted' : 'Cancelled';
            $metricText = null;
            $explainer = $opname->status === 'REJECTED'
                ? 'Stock adjustments and GL journals were not posted because the opname was rejected.'
                : 'Stock opname was cancelled before posting adjustments.';
        } elseif ($opname->status === 'APPROVED') {
            $status = 'completed';
            $statusLabel = 'Posted';
            if (abs($netVarianceValue) < 0.0001) {
                $metricText = 'Zero valuation impact';
                $explainer = sprintf(
                    'Approved for %s; no stock valuation delta required a GL journal.',
                    $branchName,
                );
            } else {
                $signedValue = ($netVarianceValue > 0 ? '+' : '-').$this->formatIdr(abs($netVarianceValue));
                $metricText = sprintf('%s · %d variances', $signedValue, $varianceCount);
                $explainer = sprintf(
                    'OPNAME_ADJ stock movements and balanced GL adjustment posted at %s.',
                    $branchName,
                );
            }
        } else {
            $status = 'pending';
            $statusLabel = 'Pending Approval';
            $metricText = null;
            $explainer = sprintf(
                'OPNAME_ADJ movements and GL valuation entries will post at %s upon approval.',
                $branchName,
            );
        }

        $documents = [];
        if ($opname->status === 'APPROVED' && $journal instanceof JournalEntry) {
            $documents[] = $this->buildJournalDocumentPill($journal, 'Adjustment GL');
        }

        return [
            'key' => 'posting',
            'icon_key' => 'landmark',
            'label' => 'Adjustment Posted',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $opname->status === 'APPROVED'
                ? ($journal?->created_at?->toIso8601String() ?? $approval?->decided_at?->toIso8601String())
                : null,
            'actor_name' => $opname->status === 'APPROVED'
                ? ($opname->approver?->full_name ?? $approval?->decider?->full_name)
                : null,
            'actor_avatar_data_url' => $opname->status === 'APPROVED'
                ? ($opname->approver?->avatar_data_url ?? $approval?->decider?->avatar_data_url)
                : null,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => null,
        ];
    }
}
