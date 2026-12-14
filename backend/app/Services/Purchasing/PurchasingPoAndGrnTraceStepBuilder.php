<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApprovalItem;
use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;
use Illuminate\Support\Collection;

final class PurchasingPoAndGrnTraceStepBuilder extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    public function buildPoStep(
        PurchaseOrder $po,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?Tenant $tenant = null,
        ?User $actor = null,
        array $activeApprovals = [],
        ?string $timezone = null,
    ): array {
        $status = match ($po->status) {
            'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'RECEIVED', 'CLOSED' => 'completed',
            'CANCELLED', 'REJECTED' => 'cancelled',
            default => 'active',
        };

        $lineCount = $po->lines->count();
        $totalFormatted = $this->formatIdr((float) $po->total_amount);

        $explainer = match ($status) {
            'completed' => sprintf('%s has been approved and authorized for warehouse receiving.', $po->po_number),
            'cancelled' => sprintf('%s was %s and will not proceed further.', $po->po_number, strtolower($this->humanizeStatus($po->status))),
            default => $po->status === 'PENDING_APPROVAL'
                ? sprintf('%s has been submitted and is awaiting management approval.', $po->po_number)
                : sprintf('%s is currently in draft. Review line items and submit for approval.', $po->po_number),
        };

        $step = [
            'key' => 'po',
            'icon_key' => 'file-text',
            'label' => 'Purchase Order',
            'status' => $status,
            'status_label' => $this->humanizeStatus($po->status),
            'timestamp' => ($po->approved_at ?? $po->submitted_at ?? $po->created_at)?->toIso8601String(),
            'actor_name' => $po->approver?->full_name ?? $po->creator?->full_name,
            'actor_avatar_data_url' => ($po->approver ?? $po->creator)?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s', $lineCount, $lineCount === 1 ? 'item' : 'items', $totalFormatted),
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => [
                [
                    'id' => $po->id,
                    'number' => $po->po_number,
                    'status' => $po->status,
                    'href' => '/purchasing/orders/'.$po->id,
                    'is_current' => $currentDocumentId === $po->id,
                    'meta' => $this->formatShortDate($po->approved_at ?? $po->created_at, $timezone),
                ],
            ],
            'next_action' => null,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolvePoStage($tenant, $po, $actor, $activeApprovals)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_ORDER', $po->id, 'po', $actor, $responsibility);
    }

    /** @return array<string, mixed> */
    public function buildGrnStep(
        PurchaseOrder $po,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?User $actor = null,
        ?Tenant $tenant = null,
        ?string $timezone = null,
    ): array {
        /** @var Collection<int, GoodsReceivedNote> $grns */
        $grns = $po->grns;
        $postedGrns = $grns->filter(static fn (GoodsReceivedNote $g): bool => $g->status === 'POSTED')->values();
        $reversedGrns = $grns->filter(static fn (GoodsReceivedNote $g): bool => $g->status === 'REVERSED')->values();

        $orderedQty = (float) $po->lines->sum('ordered_qty');
        $receivedQty = (float) $po->lines->sum('received_qty');
        $remainingQty = max(0.0, round($orderedQty - $receivedQty, 4));
        $isFullyReceived = ($orderedQty > 0 && $remainingQty <= 0.0001)
            || (in_array($po->status, ['FULLY_RECEIVED', 'RECEIVED', 'CLOSED'], true) && $postedGrns->isNotEmpty());

        if ($postedGrns->isNotEmpty() && $isFullyReceived) {
            $status = 'completed';
            $statusLabel = 'Received';
        } elseif ($postedGrns->isNotEmpty()) {
            $status = 'partial';
            $statusLabel = 'Partially Received';
        } elseif ($reversedGrns->isNotEmpty()) {
            $status = 'warning';
            $statusLabel = 'Reversed';
        } else {
            $status = 'pending';
            $statusLabel = 'Awaiting Receipt';
        }

        $latestGrn = $postedGrns->last() ?? $reversedGrns->last();
        $receivable = in_array($po->status, ['APPROVED', 'PARTIALLY_RECEIVED'], true);

        $metricText = match ($status) {
            'completed' => sprintf('%s/%s qty received (%d GRN)', $this->formatQty($receivedQty), $this->formatQty($orderedQty), $postedGrns->count()),
            'partial' => sprintf('%s/%s qty received (%d GRN)', $this->formatQty($receivedQty), $this->formatQty($orderedQty), $postedGrns->count()),
            'warning' => sprintf('%d reversed GRN · 0 active receipts', $reversedGrns->count()),
            default => sprintf('0/%s qty received', $this->formatQty($orderedQty)),
        };

        $explainer = match ($status) {
            'completed' => sprintf('All ordered quantities (%s) have been received into inventory across %d GRN.', $this->formatQty($orderedQty), $postedGrns->count()),
            'partial' => sprintf('%s of %s ordered units received so far. Remaining %s units can still be received.', $this->formatQty($receivedQty), $this->formatQty($orderedQty), $this->formatQty($remainingQty)),
            'warning' => 'All Goods Received Notes for this Purchase Order were reversed. Record a new GRN once replacement goods arrive.',
            default => $receivable
                ? 'Purchase Order is ready for warehouse receiving. Record a Goods Received Note when stock arrives.'
                : 'Warehouse receiving will unlock once the Purchase Order is approved.',
        };

        $canReceiveGrn = $this->canOfferAction($actor, ['purchasing.receive_grn', 'inventory.receive_stock'], true);
        $nextAction = ($receivable && $canReceiveGrn && in_array($status, ['pending', 'partial', 'warning'], true))
            ? [
                'label' => $status === 'partial' ? 'Receive Remaining' : 'Record GRN',
                'href' => '/purchasing/grn/create?po_id='.$po->id,
            ]
            : null;

        $step = [
            'key' => 'grn',
            'icon_key' => 'package',
            'label' => 'Goods Received',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestGrn?->received_at?->toIso8601String(),
            'actor_name' => $latestGrn?->receiver?->full_name,
            'actor_avatar_data_url' => $latestGrn?->receiver?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $grns->map(fn (GoodsReceivedNote $g): array => [
                'id' => $g->id,
                'number' => $g->grn_number,
                'status' => $g->status,
                'href' => '/purchasing/grn/'.$g->id,
                'is_current' => $currentDocumentId === $g->id,
                'meta' => $g->status === 'REVERSED'
                    ? 'Reversed'
                    : $this->formatShortDate($g->received_at, $timezone),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveGrnStage($tenant, $po, $status, $actor)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_ORDER', $po->id, 'grn', $actor, $responsibility);
    }

    /** @return array<string, mixed> */
    public function buildStandaloneGrnTrace(GoodsReceivedNote $grn): array
    {
        if ($grn->exists) {
            $grn->loadMissing(['branch:id,timezone']);
        }
        $tenant = $grn->exists ? $this->resolveTenantModel($grn->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $grn->relationLoaded('branch') ? $grn->branch?->timezone : null,
            $tenant?->default_timezone,
        );

        return [
            'flow_key' => 'purchasing_p2p',
            'flow_variant' => 'standalone',
            'current_stage_key' => 'grn',
            'current_document_id' => $grn->id,
            'progress_percent' => $grn->status === 'POSTED' ? 100 : 0,
            'summary_text' => sprintf('%s (%s) has no linked Purchase Order record.', $grn->grn_number, $this->humanizeStatus($grn->status)),
            'steps' => [
                [
                    'key' => 'grn',
                    'icon_key' => 'package',
                    'label' => 'Goods Received',
                    'status' => $grn->status === 'POSTED' ? 'completed' : 'warning',
                    'status_label' => $this->humanizeStatus($grn->status),
                    'timestamp' => $grn->received_at?->toIso8601String(),
                    'actor_name' => $grn->receiver?->full_name,
                    'actor_avatar_data_url' => $grn->receiver?->avatar_data_url,
                    'metric_text' => sprintf('%d items', $grn->lines->count()),
                    'explainer_text' => $grn->status === 'POSTED'
                        ? sprintf('%s has been posted to warehouse inventory.', $grn->grn_number)
                        : sprintf('%s was reversed.', $grn->grn_number),
                    'is_current_stage' => true,
                    'documents' => [
                        [
                            'id' => $grn->id,
                            'number' => $grn->grn_number,
                            'status' => $grn->status,
                            'href' => '/purchasing/grn/'.$grn->id,
                            'is_current' => true,
                            'meta' => $this->formatShortDate($grn->received_at, $timezone),
                        ],
                    ],
                    'next_action' => null,
                ],
            ],
        ];
    }
}
