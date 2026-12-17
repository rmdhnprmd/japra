<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentReminderService;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;

/**
 * Builds the 3-step lifecycle trace and SLA payload for a Purchase Requisition (PR).
 */
final class PurchasingRequisitionTraceBuilder extends AbstractDocumentTraceService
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
    public function build(PurchaseRequisition $pr, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->resolveActor($actor);
        $pr->loadMissing([
            'branch:id,timezone',
            'requester:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'lines:id,purchase_requisition_id,qty_requested',
            'rfqs:id,purchase_requisition_id,rfq_number,status',
            'purchaseOrders:id,purchase_requisition_id,po_number,status,total_amount',
        ]);

        $resolvedTenant = $tenant ?? $this->resolveTenantModel($pr->tenant_id);
        $timezone = $this->resolveWorkspaceTimezone($pr->branch?->timezone, $resolvedTenant?->default_timezone);
        $isCancelled = $pr->status === 'CANCELLED';

        $draftStatus = $isCancelled ? 'cancelled' : ($pr->status === 'DRAFT' ? 'active' : 'completed');
        $approvalStep = $this->buildApprovalStep($pr, $resolvedTenant, $resolvedActor, $timezone, $isCancelled);
        $conversionStep = $this->buildConversionStep($pr, $resolvedTenant, $resolvedActor, $timezone, $isCancelled);

        $currentStageKey = match ($pr->status) {
            'DRAFT' => 'pr_draft',
            'PENDING_APPROVAL' => 'pr_approval',
            default => 'pr_conversion',
        };

        $steps = [
            $this->buildDraftStep($pr, $resolvedTenant, $resolvedActor, $timezone, $draftStatus),
            $approvalStep,
            $conversionStep,
        ];

        return [
            'flow_key' => 'purchase_requisition',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $pr->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s · %s · %s',
                $pr->pr_number,
                $this->humanizeStatus($pr->status),
                $this->formatIdr((float) $pr->estimated_total),
            ),
            'sla' => $this->resolveDocumentSla($pr->tenant_id, ['PURCHASE_REQUISITION'], $pr->id, $timezone),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildDraftStep(
        PurchaseRequisition $pr,
        ?Tenant $tenant,
        ?User $actor,
        string $timezone,
        string $stepStatus,
    ): array {
        $qty = $this->formatQty((float) $pr->lines->sum('qty_requested'));
        $step = [
            'key' => 'pr_draft',
            'icon_key' => 'file-text',
            'label' => 'Requisition Draft',
            'status' => $stepStatus,
            'status_label' => $pr->status === 'DRAFT' ? 'Draft' : ($stepStatus === 'cancelled' ? 'Cancelled' : 'Submitted'),
            'timestamp' => ($pr->submitted_at ?? $pr->created_at)?->toIso8601String(),
            'actor_name' => $pr->requester?->full_name,
            'actor_avatar_data_url' => $pr->requester?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s qty', $pr->lines->count(), $pr->lines->count() === 1 ? 'line' : 'lines', $qty),
            'explainer_text' => match ($stepStatus) {
                'cancelled' => sprintf('Purchase Requisition %s was cancelled.', $pr->pr_number),
                'active' => sprintf('%s is in draft. Submit for approval when items are finalized.', $pr->pr_number),
                default => sprintf('%s was submitted for management approval.', $pr->pr_number),
            },
            'is_current_stage' => $pr->status === 'DRAFT',
            'documents' => [[
                'id' => $pr->id,
                'number' => $pr->pr_number,
                'status' => $pr->status,
                'href' => '/purchasing/requisitions/'.$pr->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($pr->created_at, $timezone),
            ]],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $pr->status === 'DRAFT') {
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $pr->branch_id,
                actionLabel: 'Submit Requisition',
                requiredPermissions: ['purchasing.create_po'],
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: ['Purchasing'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_REQUISITION', $pr->id, 'pr_draft', $actor, $resp);
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildApprovalStep(
        PurchaseRequisition $pr,
        ?Tenant $tenant,
        ?User $actor,
        string $timezone,
        bool $isCancelled,
    ): array {
        $approved = in_array($pr->status, ['APPROVED', 'CONVERTED'], true);
        $status = $isCancelled ? 'cancelled' : ($approved ? 'completed' : ($pr->status === 'PENDING_APPROVAL' ? 'active' : 'pending'));
        $step = [
            'key' => 'pr_approval',
            'icon_key' => 'check-circle',
            'label' => 'PR Approval',
            'status' => $status,
            'status_label' => match ($status) {
                'cancelled' => 'Cancelled',
                'completed' => 'Approved',
                'active' => 'Pending Approval',
                default => 'Pending',
            },
            'timestamp' => $pr->approved_at?->toIso8601String(),
            'actor_name' => $pr->approver?->full_name,
            'actor_avatar_data_url' => $pr->approver?->avatar_data_url,
            'metric_text' => $this->formatIdr((float) $pr->estimated_total),
            'explainer_text' => match ($status) {
                'cancelled' => sprintf('%s approval was cancelled.', $pr->pr_number),
                'completed' => sprintf('%s was approved and is ready for RFQ or PO conversion.', $pr->pr_number),
                'active' => sprintf('%s is awaiting management approval.', $pr->pr_number),
                default => 'Approval unlocks once requisition draft is submitted.',
            },
            'is_current_stage' => $pr->status === 'PENDING_APPROVAL',
            'documents' => [],
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $pr->status === 'PENDING_APPROVAL') {
            $active = ($this->approvalLoader ?? new ActiveApprovalLoader)->load($tenant->id, ['PURCHASE_REQUISITION'], [$pr->id]);
            $tier = max(1, (int) (($active['PURCHASE_REQUISITION:'.$pr->id] ?? null)?->tier_level ?? 1));
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $pr->branch_id,
                actionLabel: sprintf('Tier %d PR Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_filter([$pr->requested_by]),
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_REQUISITION', $pr->id, 'pr_approval', $actor, $resp);
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildConversionStep(
        PurchaseRequisition $pr,
        ?Tenant $tenant,
        ?User $actor,
        string $timezone,
        bool $isCancelled,
    ): array {
        $hasDownstream = $pr->status === 'CONVERTED' || $pr->purchaseOrders->isNotEmpty() || $pr->rfqs->isNotEmpty();
        $status = $isCancelled ? 'cancelled' : ($pr->status === 'CONVERTED' ? 'completed' : ($pr->status === 'APPROVED' ? 'active' : ($hasDownstream ? 'partial' : 'pending')));

        $docs = [];
        foreach ($pr->rfqs as $rfq) {
            $docs[] = ['id' => $rfq->id, 'number' => $rfq->rfq_number, 'status' => $rfq->status, 'href' => '/purchasing/rfqs/'.$rfq->id, 'is_current' => false, 'meta' => $this->humanizeStatus($rfq->status)];
        }
        foreach ($pr->purchaseOrders as $po) {
            $docs[] = ['id' => $po->id, 'number' => $po->po_number, 'status' => $po->status, 'href' => '/purchasing/orders/'.$po->id, 'is_current' => false, 'meta' => $this->formatIdr((float) $po->total_amount)];
        }

        $step = [
            'key' => 'pr_conversion',
            'icon_key' => 'shopping-cart',
            'label' => 'RFQ / PO Conversion',
            'status' => $status,
            'status_label' => match ($status) {
                'cancelled' => 'Cancelled',
                'completed' => 'Converted',
                'active' => 'Ready to Convert',
                'partial' => 'In Sourcing',
                default => 'Pending',
            },
            'timestamp' => $pr->converted_at?->toIso8601String(),
            'actor_name' => null,
            'metric_text' => $docs !== [] ? sprintf('%d downstream doc(s)', count($docs)) : null,
            'explainer_text' => match ($status) {
                'cancelled' => 'Sourcing conversion was cancelled with the requisition.',
                'completed' => 'Requisition has been converted to downstream RFQ / Purchase Order.',
                'active' => 'Requisition is approved. Create an RFQ or convert directly to a Purchase Order.',
                default => 'RFQ and Purchase Order conversion unlocks after approval.',
            },
            'is_current_stage' => in_array($pr->status, ['APPROVED', 'CONVERTED'], true),
            'documents' => $docs,
            'next_action' => ($pr->status === 'APPROVED' && $this->canOfferAction($actor, ['purchasing.create_po'], true))
                ? ['label' => 'Create RFQ', 'href' => '/purchasing/rfqs/create?pr_id='.$pr->id]
                : null,
        ];

        if ($tenant instanceof Tenant && $this->responsibilityResolver !== null && $pr->status === 'APPROVED') {
            $resp = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $pr->branch_id,
                actionLabel: 'Convert to RFQ / PO',
                requiredPermissions: ['purchasing.create_po'],
                viewer: $actor,
                isMutation: true,
                fallbackRoleLabels: ['Purchasing'],
            );

            return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_REQUISITION', $pr->id, 'pr_conversion', $actor, $resp);
        }

        return $step;
    }
}
