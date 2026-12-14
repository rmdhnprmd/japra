<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\BranchTransfer;
use App\Models\BranchTransferLine;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;

/**
 * Builds canonical DocumentTraceDto timelines for Branch Transfers.
 */
final class BranchTransferDocumentTraceBuilder extends AbstractInventoryDocumentTraceBuilder
{
    /** @return array<string, mixed> */
    public function build(BranchTransfer $transfer, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        if ($transfer->exists) {
            $transfer->loadMissing([
                'originBranch:id,code,name,timezone',
                'destinationBranch:id,code,name,timezone',
                'creator:id,full_name,avatar_data_url',
                'dispatcher:id,full_name,avatar_data_url',
                'receiver:id,full_name,avatar_data_url',
                'resolver:id,full_name,avatar_data_url',
                'lines',
            ]);
        }

        $tenant = $transfer->exists ? $this->resolveTenantModel($transfer->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $transfer->relationLoaded('originBranch') ? $transfer->originBranch?->timezone : null,
            $tenant?->default_timezone,
        );

        $approval = null;
        $journalsBySource = collect();
        $activeApprovals = [];

        if ($transfer->exists) {
            $approval = $this->loadLatestApproval($transfer->tenant_id, 'BRANCH_TRANSFER', $transfer->id);

            $journalsBySource = JournalEntry::query()
                ->where('tenant_id', $transfer->tenant_id)
                ->where('source_id', $transfer->id)
                ->whereIn('source_type', ['BRANCH_TRANSFER_DISPATCH', 'BRANCH_TRANSFER_RECEIVE'])
                ->get(['id', 'journal_number', 'source_type', 'status', 'posting_date'])
                ->keyBy('source_type');

            if ($tenant instanceof Tenant) {
                $activeApprovals = $this->hydrateActiveApprovals(
                    $tenant,
                    'BRANCH_TRANSFER',
                    $transfer->id,
                    $approval,
                    $transfer->status === 'PENDING_APPROVAL',
                );
            }
        }

        $lineCount = $transfer->lines->count();
        $totalRequestedQty = (float) $transfer->lines->sum(static fn (BranchTransferLine $l): float => (float) $l->requested_qty);
        $totalDispatchedQty = (float) $transfer->lines->sum(static fn (BranchTransferLine $l): float => (float) $l->dispatched_qty);
        $totalReceivedQty = (float) $transfer->lines->sum(static fn (BranchTransferLine $l): float => (float) $l->received_qty);
        $estimatedValue = (float) $transfer->lines->sum(static fn (BranchTransferLine $l): float => (float) $l->requested_qty * (float) $l->unit_cost_snapshot);
        $dispatchedValue = (float) $transfer->lines->sum(static fn (BranchTransferLine $l): float => (float) $l->dispatched_qty * (float) $l->unit_cost_snapshot);

        $originName = $transfer->originBranch?->name ?? 'Origin Branch';
        $destName = $transfer->destinationBranch?->name ?? 'Destination Branch';

        $hasApprovalStage = $approval instanceof ApprovalItem
            || in_array($transfer->status, ['PENDING_APPROVAL', 'CANCELLED'], true)
            || $transfer->transfer_scope !== 'INTERNAL_UNIT';

        $currentStageKey = match ($transfer->status) {
            'PENDING_APPROVAL' => 'approval',
            'CANCELLED' => $hasApprovalStage ? 'approval' : 'request',
            'DRAFT' => 'dispatch',
            default => 'receive',
        };

        $steps = [
            $this->buildRequestStep(
                transfer: $transfer,
                originName: $originName,
                destName: $destName,
                lineCount: $lineCount,
                totalRequestedQty: $totalRequestedQty,
                estimatedValue: $estimatedValue,
                timezone: $timezone,
                isCurrentStage: $currentStageKey === 'request',
            ),
        ];

        if ($hasApprovalStage) {
            $steps[] = $this->buildApprovalStep(
                transfer: $transfer,
                approval: $approval,
                tenant: $tenant,
                actor: $resolvedActor,
                activeApprovals: $activeApprovals,
                isCurrentStage: $currentStageKey === 'approval',
            );
        }

        /** @var ?JournalEntry $dispatchJournal */
        $dispatchJournal = $journalsBySource->get('BRANCH_TRANSFER_DISPATCH');
        $steps[] = $this->buildDispatchStep(
            transfer: $transfer,
            originName: $originName,
            destName: $destName,
            totalRequestedQty: $totalRequestedQty,
            totalDispatchedQty: $totalDispatchedQty,
            dispatchedValue: $dispatchedValue,
            dispatchJournal: $dispatchJournal,
            tenant: $tenant,
            actor: $resolvedActor,
            isCurrentStage: $currentStageKey === 'dispatch',
        );

        /** @var ?JournalEntry $receiveJournal */
        $receiveJournal = $journalsBySource->get('BRANCH_TRANSFER_RECEIVE');
        $steps[] = $this->buildReceiveStep(
            transfer: $transfer,
            destName: $destName,
            totalDispatchedQty: $totalDispatchedQty,
            totalReceivedQty: $totalReceivedQty,
            receiveJournal: $receiveJournal,
            tenant: $tenant,
            actor: $resolvedActor,
            isCurrentStage: $currentStageKey === 'receive',
        );

        $sla = $this->buildDocumentSla($approval, $timezone);
        $skuSummary = sprintf('%d %s', $lineCount, $lineCount === 1 ? 'SKU' : 'SKUs');

        return [
            'flow_key' => 'inventory_branch_transfer',
            'flow_variant' => $hasApprovalStage ? 'standard' : 'standalone',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $transfer->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf('%s → %s · %s · %s', $originName, $destName, $skuSummary, $this->humanizeStatus($transfer->status)),
            'sla' => $sla,
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildRequestStep(
        BranchTransfer $transfer,
        string $originName,
        string $destName,
        int $lineCount,
        float $totalRequestedQty,
        float $estimatedValue,
        string $timezone,
        bool $isCurrentStage,
    ): array {
        $skuLabel = $lineCount === 1 ? 'SKU' : 'SKUs';
        $metricText = $estimatedValue > 0.0
            ? sprintf('%d %s · %s', $lineCount, $skuLabel, $this->formatIdr($estimatedValue))
            : sprintf('%d %s · %s qty', $lineCount, $skuLabel, $this->formatQty($totalRequestedQty));

        return [
            'key' => 'request',
            'icon_key' => 'file-text',
            'label' => 'Transfer Requested',
            'status' => 'completed',
            'status_label' => 'Requested',
            'timestamp' => $transfer->created_at?->toIso8601String(),
            'actor_name' => $transfer->creator?->full_name,
            'actor_avatar_data_url' => $transfer->creator?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => sprintf(
                '%s requested from %s to %s (%s).',
                $transfer->transfer_number,
                $originName,
                $destName,
                $this->humanizeStatus($transfer->transfer_scope),
            ),
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $transfer->id,
                'number' => $transfer->transfer_number,
                'status' => $transfer->status,
                'href' => '/inventory/transfers/'.$transfer->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($transfer->created_at, $timezone),
            ]],
            'next_action' => null,
        ];
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildApprovalStep(
        BranchTransfer $transfer,
        ?ApprovalItem $approval,
        ?Tenant $tenant,
        ?User $actor,
        array $activeApprovals,
        bool $isCurrentStage,
    ): array {
        $isCancelledOrRejected = $transfer->status === 'CANCELLED' || $approval?->status === 'REJECTED';
        $isPending = $transfer->status === 'PENDING_APPROVAL';

        if ($isCancelledOrRejected) {
            $status = 'cancelled';
            $statusLabel = 'Rejected';
            $explainer = $approval?->decision_notes
                ? sprintf('Transfer approval rejected: %s', $approval->decision_notes)
                : 'Transfer approval was rejected and the request was cancelled.';
        } elseif ($isPending) {
            $status = 'active';
            $statusLabel = $approval?->status === 'ESCALATED' ? 'Escalated' : 'Pending Approval';
            $explainer = sprintf(
                'Awaiting governance approval before %s can dispatch stock.',
                $transfer->originBranch?->name ?? 'origin branch',
            );
        } else {
            $status = 'completed';
            $statusLabel = 'Approved';
            $explainer = 'Governance approval cleared; transfer is authorized for origin dispatch.';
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
            'label' => 'Transfer Approval',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $approval?->decided_at?->toIso8601String() ?? $approval?->created_at?->toIso8601String(),
            'actor_name' => $approval?->decider?->full_name,
            'actor_avatar_data_url' => $approval?->decider?->avatar_data_url,
            'metric_text' => $approval instanceof ApprovalItem
                ? 'Tier '.max(1, (int) $approval->tier_level)
                : $this->humanizeStatus($transfer->transfer_scope),
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => $nextAction,
        ];

        if ($status === 'active' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveBranchTransferApprovalStage(
                $tenant,
                $transfer,
                $actor,
                $activeApprovals,
            );
            $step = $this->attachResponsibilityAndReminder(
                $step,
                $tenant,
                'BRANCH_TRANSFER',
                $transfer->id,
                'approval',
                $actor,
                $responsibility,
            );
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildDispatchStep(
        BranchTransfer $transfer,
        string $originName,
        string $destName,
        float $totalRequestedQty,
        float $totalDispatchedQty,
        float $dispatchedValue,
        ?JournalEntry $dispatchJournal,
        ?Tenant $tenant,
        ?User $actor,
        bool $isCurrentStage,
    ): array {
        if ($transfer->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Cancelled';
            $metricText = null;
            $explainer = 'Transfer was cancelled prior to origin dispatch.';
        } elseif ($transfer->status === 'PENDING_APPROVAL') {
            $status = 'pending';
            $statusLabel = 'Waiting Approval';
            $metricText = sprintf('%s qty planned', $this->formatQty($totalRequestedQty));
            $explainer = sprintf('%s will unlock for dispatch once approval completes.', $originName);
        } elseif ($transfer->status === 'DRAFT') {
            $status = 'active';
            $statusLabel = 'Ready to Dispatch';
            $metricText = sprintf('%s qty planned', $this->formatQty($totalRequestedQty));
            $explainer = sprintf('Ready at %s for outbound dispatch toward %s at 0%% markup.', $originName, $destName);
        } else {
            $status = 'completed';
            $statusLabel = 'Dispatched';
            $metricText = $dispatchedValue > 0.0
                ? sprintf('%s qty · %s', $this->formatQty($totalDispatchedQty), $this->formatIdr($dispatchedValue))
                : sprintf('%s qty dispatched', $this->formatQty($totalDispatchedQty));
            $explainer = sprintf(
                'Stock dispatched from %s to %s in-transit inventory.',
                $originName,
                $destName,
            );
        }

        $documents = [];
        if ($dispatchJournal instanceof JournalEntry) {
            $documents[] = $this->buildJournalDocumentPill($dispatchJournal, 'Dispatch GL');
        }

        $step = [
            'key' => 'dispatch',
            'icon_key' => 'truck',
            'label' => 'Origin Dispatch',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $transfer->dispatched_at?->toIso8601String(),
            'actor_name' => $transfer->dispatcher?->full_name,
            'actor_avatar_data_url' => $transfer->dispatcher?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => null,
        ];

        if ($transfer->status === 'DRAFT' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveBranchTransferDispatchStage(
                $tenant,
                $transfer,
                $actor,
            );
            $step = $this->attachResponsibilityAndReminder(
                $step,
                $tenant,
                'BRANCH_TRANSFER',
                $transfer->id,
                'dispatch',
                $actor,
                $responsibility,
            );
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildReceiveStep(
        BranchTransfer $transfer,
        string $destName,
        float $totalDispatchedQty,
        float $totalReceivedQty,
        ?JournalEntry $receiveJournal,
        ?Tenant $tenant,
        ?User $actor,
        bool $isCurrentStage,
    ): array {
        if ($transfer->status === 'CANCELLED') {
            $status = 'cancelled';
            $statusLabel = 'Cancelled';
            $metricText = null;
            $explainer = 'Transfer cancelled before reaching destination receipt.';
        } elseif (in_array($transfer->status, ['PENDING_APPROVAL', 'DRAFT'], true)) {
            $status = 'pending';
            $statusLabel = 'Awaiting Dispatch';
            $metricText = null;
            $explainer = sprintf('%s will verify inbound stock upon arrival.', $destName);
        } elseif ($transfer->status === 'IN_TRANSIT') {
            $status = 'active';
            $statusLabel = 'In Transit';
            $metricText = sprintf('%s qty in transit', $this->formatQty($totalDispatchedQty));
            $explainer = sprintf('Stock is in transit to %s; destination staff (excluding dispatcher) must confirm receipt.', $destName);
        } elseif (in_array($transfer->status, ['SHORTAGE_ESCALATED', 'OVER_RECEIVED'], true)) {
            $status = 'warning';
            $statusLabel = $transfer->status === 'SHORTAGE_ESCALATED' ? 'Shortage Escalated' : 'Over Received';
            $metricText = sprintf('%s / %s qty', $this->formatQty($totalReceivedQty), $this->formatQty($totalDispatchedQty));
            $explainer = sprintf(
                'Received at %s with quantity variance (%s).',
                $destName,
                $this->humanizeStatus($transfer->shortage_resolution ?? $transfer->over_receive_resolution ?? $transfer->status),
            );
        } else {
            $status = 'completed';
            $statusLabel = $transfer->status === 'RESOLVED' ? 'Received & Resolved' : 'Received';
            $metricText = sprintf('%s / %s qty', $this->formatQty($totalReceivedQty), $this->formatQty($totalDispatchedQty));
            $explainer = $transfer->status === 'RESOLVED'
                ? sprintf('Received at %s with variance resolved (%s).', $destName, $this->humanizeStatus($transfer->shortage_resolution ?? $transfer->over_receive_resolution))
                : sprintf('Received in full at %s and posted to destination inventory.', $destName);
        }

        $documents = [];
        if ($receiveJournal instanceof JournalEntry) {
            $documents[] = $this->buildJournalDocumentPill($receiveJournal, 'Receipt GL');
        }

        $receiptActor = $transfer->status === 'RESOLVED' && $transfer->resolver !== null
            ? $transfer->resolver
            : $transfer->receiver;

        $step = [
            'key' => 'receive',
            'icon_key' => 'package',
            'label' => 'Destination Receipt',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => ($transfer->resolved_at ?? $transfer->received_at)?->toIso8601String(),
            'actor_name' => $receiptActor?->full_name,
            'actor_avatar_data_url' => $receiptActor?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $documents,
            'next_action' => null,
        ];

        if ($transfer->status === 'IN_TRANSIT' && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $responsibility = $this->stageResponsibilityResolver->resolveBranchTransferReceiveStage(
                $tenant,
                $transfer,
                $actor,
            );
            $step = $this->attachResponsibilityAndReminder(
                $step,
                $tenant,
                'BRANCH_TRANSFER',
                $transfer->id,
                'receive',
                $actor,
                $responsibility,
            );
        }

        return $step;
    }
}
