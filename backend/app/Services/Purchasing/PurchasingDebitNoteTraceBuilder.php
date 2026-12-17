<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\DebitNote;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;

/**
 * Builds the 3-to-4-step document lifecycle trace and SLA payload for a Purchasing Debit Note.
 */
final class PurchasingDebitNoteTraceBuilder extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        ?DocumentReminderService $reminderService = null,
        private readonly ?DocumentResponsibilityResolver $responsibilityResolver = null,
        private readonly ?ActiveApprovalLoader $approvalLoader = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /** @return array<string, mixed> */
    public function build(DebitNote $dn, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->resolveActor($actor);
        $dn->loadMissing([
            'branch:id,timezone',
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'returnDispatcher:id,full_name,avatar_data_url',
            'poster:id,full_name,avatar_data_url',
            'supplierBill:id,bill_number,status,total_amount,created_at',
            'lines:id,debit_note_id,qty',
        ]);

        $resolvedTenant = $tenant ?? $this->resolveTenantModel($dn->tenant_id);
        $timezone = $this->resolveWorkspaceTimezone($dn->branch?->timezone, $resolvedTenant?->default_timezone);
        $needsPhysicalDispatch = $dn->return_type === 'PHYSICAL_RETURN';
        $isCancelled = $dn->status === 'CANCELLED';

        $steps = [];
        if ($dn->supplierBill instanceof SupplierBill) {
            $steps[] = $this->buildSourceBillStep($dn, $dn->supplierBill, $timezone);
        }

        $steps[] = $this->buildApprovalStep($dn, $resolvedTenant, $resolvedActor, $timezone, $isCancelled);

        $currentStageKey = in_array($dn->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true)
            ? 'dn_approval'
            : 'dn_posting';

        if ($needsPhysicalDispatch) {
            $dispatchActive = ! $isCancelled && $dn->status === 'APPROVED' && $dn->return_dispatched_at === null;
            if ($dispatchActive) {
                $currentStageKey = 'return_dispatch';
            }
            $steps[] = $this->buildReturnDispatchStep($dn, $resolvedTenant, $resolvedActor, $isCancelled, $dispatchActive);
        }

        $postingReady = ! $isCancelled && $dn->status === 'APPROVED' && (! $needsPhysicalDispatch || $dn->return_dispatched_at !== null);
        if ($dn->status === 'POSTED' || $postingReady) {
            $currentStageKey = 'dn_posting';
        }
        $steps[] = $this->buildPostingStep($dn, $resolvedTenant, $resolvedActor, $isCancelled, $postingReady, $needsPhysicalDispatch, $currentStageKey === 'dn_posting');

        return [
            'flow_key' => 'purchasing_debit_note',
            'flow_variant' => $dn->supplierBill instanceof SupplierBill ? 'standard' : 'standalone',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $dn->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s · %s · %s',
                $dn->dn_number,
                $this->humanizeStatus($dn->status),
                $this->formatIdr((float) $dn->total_amount),
            ),
            'sla' => $this->resolveDocumentSla($dn->tenant_id, ['DEBIT_NOTE'], $dn->id, $timezone),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildSourceBillStep(DebitNote $dn, SupplierBill $bill, string $timezone): array
    {
        return [
            'key' => 'source_bill',
            'icon_key' => 'receipt',
            'label' => 'Source Supplier Bill',
            'status' => 'completed',
            'status_label' => $this->humanizeStatus($bill->status),
            'timestamp' => $bill->created_at?->toIso8601String(),
            'actor_name' => null,
            'metric_text' => $this->formatIdr((float) $bill->total_amount),
            'explainer_text' => sprintf('Debit Note %s references Supplier Bill %s.', $dn->dn_number, $bill->bill_number),
            'is_current_stage' => false,
            'documents' => [[
                'id' => $bill->id,
                'number' => $bill->bill_number,
                'status' => $bill->status,
                'href' => '/purchasing/bills/'.$bill->id,
                'is_current' => false,
                'meta' => $this->formatShortDate($bill->created_at, $timezone),
            ]],
            'next_action' => null,
        ];
    }

    /** @return array<string, mixed> */
    private function buildApprovalStep(DebitNote $dn, ?Tenant $tenant, ?User $actor, string $timezone, bool $isCancelled): array
    {
        $approved = in_array($dn->status, ['APPROVED', 'POSTED'], true);
        $status = $isCancelled ? 'cancelled' : ($approved ? 'completed' : 'active');
        $isCurrent = in_array($dn->status, ['DRAFT', 'PENDING_APPROVAL', 'CANCELLED'], true);

        $step = [
            'key' => 'dn_approval',
            'icon_key' => 'file-text',
            'label' => 'Debit Note Approval',
            'status' => $status,
            'status_label' => $this->humanizeStatus($dn->status),
            'timestamp' => ($dn->approved_at ?? $dn->created_at)?->toIso8601String(),
            'actor_name' => $dn->approver?->full_name ?? $dn->creator?->full_name,
            'actor_avatar_data_url' => ($dn->approver ?? $dn->creator)?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s', $dn->lines->count(), $dn->lines->count() === 1 ? 'line' : 'lines', $this->formatIdr((float) $dn->total_amount)),
            'explainer_text' => match ($status) {
                'completed' => sprintf('%s has been approved for return/adjustment processing.', $dn->dn_number),
                'cancelled' => sprintf('%s was cancelled and will not proceed further.', $dn->dn_number),
                default => $dn->status === 'PENDING_APPROVAL'
                    ? sprintf('%s is awaiting management approval.', $dn->dn_number)
                    : sprintf('%s is in draft. Submit for approval to continue.', $dn->dn_number),
            },
            'is_current_stage' => $isCurrent,
            'documents' => [[
                'id' => $dn->id,
                'number' => $dn->dn_number,
                'status' => $dn->status,
                'href' => '/purchasing/debit-notes/'.$dn->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($dn->created_at, $timezone),
            ]],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $dn->status === 'PENDING_APPROVAL') {
            $active = ($this->approvalLoader ?? new ActiveApprovalLoader)->load($tenant->id, ['DEBIT_NOTE'], [$dn->id]);
            $tier = max(1, (int) (($active['DEBIT_NOTE:'.$dn->id] ?? null)?->tier_level ?? 1));
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $dn->branch_id,
                actionLabel: sprintf('Tier %d Debit Note Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_filter([$dn->created_by]),
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'DEBIT_NOTE', $dn->id, 'dn_approval', $actor, $resp);
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildReturnDispatchStep(DebitNote $dn, ?Tenant $tenant, ?User $actor, bool $isCancelled, bool $isActive): array
    {
        $dispatched = ! $isCancelled && ($dn->status === 'POSTED' || ($dn->status === 'APPROVED' && $dn->return_dispatched_at !== null));
        $status = $isCancelled ? 'cancelled' : ($dispatched ? 'completed' : ($isActive ? 'active' : 'pending'));

        $step = [
            'key' => 'return_dispatch',
            'icon_key' => 'package',
            'label' => 'Return Goods Dispatch',
            'status' => $status,
            'status_label' => match ($status) {
                'cancelled' => 'Cancelled',
                'completed' => 'Dispatched',
                'active' => 'Awaiting Dispatch',
                default => 'Pending',
            },
            'timestamp' => $dn->return_dispatched_at?->toIso8601String(),
            'actor_name' => $dn->returnDispatcher?->full_name,
            'actor_avatar_data_url' => $dn->returnDispatcher?->avatar_data_url,
            'metric_text' => sprintf('%s qty returned', $this->formatQty((float) $dn->lines->sum('qty'))),
            'explainer_text' => match ($status) {
                'cancelled' => sprintf('Warehouse return dispatch was cancelled along with %s.', $dn->dn_number),
                'completed' => 'Physical goods have been dispatched back to the supplier.',
                'active' => 'Debit Note is approved. Warehouse must dispatch returned goods before Finance AP adjustment.',
                default => 'Warehouse dispatch unlocks after Debit Note approval.',
            },
            'is_current_stage' => $isActive,
            'documents' => [],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $isActive) {
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $dn->branch_id,
                actionLabel: 'Dispatch Return Goods',
                requiredPermissions: ['purchasing.receive_grn', 'inventory.receive_stock'],
                excludedUserIds: array_filter([$dn->created_by]),
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: ['Warehouse Staff'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'DEBIT_NOTE', $dn->id, 'return_dispatch', $actor, $resp);
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildPostingStep(
        DebitNote $dn,
        ?Tenant $tenant,
        ?User $actor,
        bool $isCancelled,
        bool $postingReady,
        bool $needsPhysicalDispatch,
        bool $isCurrentStage,
    ): array {
        $status = $isCancelled ? 'cancelled' : ($dn->status === 'POSTED' ? 'completed' : ($postingReady ? 'active' : 'pending'));

        $step = [
            'key' => 'dn_posting',
            'icon_key' => 'wallet',
            'label' => 'Finance AP Adjustment',
            'status' => $status,
            'status_label' => match ($status) {
                'cancelled' => 'Cancelled',
                'completed' => 'Posted',
                'active' => 'Ready to Post',
                default => 'Pending',
            },
            'timestamp' => $dn->posted_at?->toIso8601String(),
            'actor_name' => $dn->poster?->full_name,
            'actor_avatar_data_url' => $dn->poster?->avatar_data_url,
            'metric_text' => $this->formatIdr((float) $dn->total_amount),
            'explainer_text' => match ($status) {
                'cancelled' => sprintf('Finance AP posting was cancelled along with %s.', $dn->dn_number),
                'completed' => sprintf('AP debit / supplier credit journal for %s has been posted.', $dn->dn_number),
                'active' => 'Ready for Finance / Accounting to post the AP reversal journal entry.',
                default => $needsPhysicalDispatch
                    ? 'AP posting unlocks after Warehouse dispatches the returned goods.'
                    : 'AP posting unlocks after Debit Note approval.',
            },
            'is_current_stage' => $isCurrentStage,
            'documents' => [],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $postingReady) {
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $dn->branch_id,
                actionLabel: 'Post AP Adjustment',
                requiredPermissions: ['purchasing.verify_3way', 'finance.journal_create'],
                excludedUserIds: array_filter([$dn->created_by]),
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: ['Accountant'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'DEBIT_NOTE', $dn->id, 'dn_posting', $actor, $resp);
        }

        return $step;
    }
}
