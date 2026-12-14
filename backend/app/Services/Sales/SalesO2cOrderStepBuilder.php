<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\DeliveryOrder;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Builds Quotation, Sales Order, Delivery Order, and standalone Quotation trace steps for Sales O2C flows.
 */
final class SalesO2cOrderStepBuilder
{
    public function __construct(
        private readonly SalesDocumentTraceSupport $support,
    ) {}

    /** @return array<string, mixed> */
    public function buildQuotationStep(
        SalesQuotation $sq,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?Tenant $tenant = null,
        ?User $actor = null,
    ): array {
        $isConverted = ($sq->converted_sales_order_id !== null && $sq->converted_sales_order_id !== '')
            || $sq->status === 'CONVERTED';

        $status = match (true) {
            $isConverted => 'completed',
            in_array($sq->status, ['REJECTED', 'EXPIRED', 'CANCELLED'], true) => 'cancelled',
            default => 'active',
        };

        $step = [
            'key' => 'quotation',
            'icon_key' => 'file-check',
            'label' => 'Quotation',
            'status' => $status,
            'status_label' => $isConverted ? 'Converted' : $this->support->statusLabel($sq->status),
            'timestamp' => ($sq->sent_at ?? $sq->created_at)?->toIso8601String(),
            'actor_name' => $sq->creator?->full_name,
            'actor_avatar_data_url' => $sq->creator?->avatar_data_url,
            'metric_text' => $this->support->idr((float) $sq->total_amount),
            'explainer_text' => match ($status) {
                'completed' => sprintf('%s has been converted into a Sales Order.', $sq->quotation_number),
                'cancelled' => sprintf('%s is %s and closed.', $sq->quotation_number, strtolower($this->support->statusLabel($sq->status))),
                default => sprintf('%s is %s and awaiting conversion to a Sales Order.', $sq->quotation_number, strtolower($this->support->statusLabel($sq->status))),
            },
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $sq->id,
                'number' => $sq->quotation_number,
                'status' => $sq->status,
                'href' => '/sales/quotations/'.$sq->id,
                'is_current' => $currentDocumentId === $sq->id,
                'meta' => $this->support->shortDate($sq->created_at),
            ]],
            'next_action' => null,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveQuotationStage($tenant, $sq, $actor)
            : null;

        return $this->support->attachStageMetadata($step, $tenant, 'SALES_QUOTATION', $sq->id, 'quotation', $actor, $responsibility);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    public function buildSoStep(
        SalesOrder $so,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?Tenant $tenant = null,
        ?User $actor = null,
        array $activeApprovals = [],
    ): array {
        $status = match ($so->status) {
            'CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID' => 'completed',
            'CANCELLED', 'REJECTED' => 'cancelled',
            default => 'active',
        };

        $lineCount = $so->lines->count();
        $totalFormatted = $this->support->idr((float) $so->total_amount);

        $explainer = match ($status) {
            'completed' => sprintf('%s has been confirmed and authorized for fulfillment.', $so->so_number),
            'cancelled' => sprintf('%s was %s and will not proceed further.', $so->so_number, strtolower($this->support->statusLabel($so->status))),
            default => $so->status === 'PENDING_APPROVAL'
                ? sprintf('%s has been submitted and is awaiting management approval.', $so->so_number)
                : sprintf('%s is in draft. Review terms and submit for confirmation/approval.', $so->so_number),
        };

        $step = [
            'key' => 'so',
            'icon_key' => 'file-text',
            'label' => 'Sales Order',
            'status' => $status,
            'status_label' => $this->support->statusLabel($so->status),
            'timestamp' => ($so->confirmed_at ?? $so->submitted_at ?? $so->created_at)?->toIso8601String(),
            'actor_name' => $so->approver?->full_name ?? $so->creator?->full_name,
            'actor_avatar_data_url' => ($so->approver ?? $so->creator)?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s', $lineCount, $lineCount === 1 ? 'item' : 'items', $totalFormatted),
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $so->id,
                'number' => $so->so_number,
                'status' => $so->status,
                'href' => '/sales/orders/'.$so->id,
                'is_current' => $currentDocumentId === $so->id,
                'meta' => $this->support->shortDate($so->confirmed_at ?? $so->created_at),
            ]],
            'next_action' => null,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveSoStage($tenant, $so, $actor, $activeApprovals)
            : null;

        return $this->support->attachStageMetadata($step, $tenant, 'SALES_ORDER', $so->id, 'so', $actor, $responsibility);
    }

    /** @return array<string, mixed> */
    public function buildDeliveryStep(
        SalesOrder $so,
        ?User $actor = null,
        ?Tenant $tenant = null,
        bool $isCurrentStage = false,
        string $currentDocumentId = '',
    ): array {
        /** @var Collection<int, DeliveryOrder> $dos */
        $dos = $so->deliveryOrders;
        $postedDos = $dos->filter(static fn (DeliveryOrder $d): bool => $d->status !== 'CANCELLED')->values();

        $orderedQty = (float) $so->lines->sum('ordered_qty');
        $deliveredQty = (float) $so->lines->sum('delivered_qty');
        $remainingQty = max(0.0, round($orderedQty - $deliveredQty, 4));
        $isFullyDelivered = $orderedQty > 0
            ? $remainingQty <= 0.0001
            : (in_array($so->status, ['DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true) && $postedDos->isNotEmpty());

        if ($postedDos->isNotEmpty() && $isFullyDelivered) {
            $status = 'completed';
            $statusLabel = 'Delivered';
        } elseif ($postedDos->isNotEmpty() || $deliveredQty > 0) {
            $status = 'partial';
            $statusLabel = 'Partially Delivered';
        } elseif ($this->support->isTerminalSo($so)) {
            $status = 'cancelled';
            $statusLabel = $this->support->statusLabel($so->status);
        } else {
            $status = 'pending';
            $statusLabel = 'Awaiting Dispatch';
        }

        $latestDo = $postedDos->last();
        $dispatchable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true)
            && ($orderedQty <= 0 || $remainingQty > 0.0001);

        $metricText = match ($status) {
            'completed', 'partial' => sprintf('%s/%s qty dispatched (%d DO)', $this->support->qty($deliveredQty), $this->support->qty($orderedQty), $postedDos->count()),
            'cancelled' => sprintf('%s ordered · %s', $this->support->qty($orderedQty), strtolower($statusLabel)),
            default => sprintf('0/%s qty dispatched', $this->support->qty($orderedQty)),
        };

        $explainer = match ($status) {
            'completed' => sprintf('All ordered quantities (%s) have been dispatched across %d Delivery Order(s).', $this->support->qty($orderedQty), $postedDos->count()),
            'partial' => sprintf('%s of %s ordered units dispatched. %s units remaining.', $this->support->qty($deliveredQty), $this->support->qty($orderedQty), $this->support->qty($remainingQty)),
            'cancelled' => sprintf('Warehouse dispatch was %s along with %s.', strtolower($statusLabel), $so->so_number),
            default => $dispatchable
                ? 'Sales Order is confirmed and ready for Warehouse outbound dispatch.'
                : 'Warehouse dispatch unlocks once the Sales Order is confirmed.',
        };

        $canDispatch = $this->support->canOffer($actor, ['inventory.dispatch_outbound'], true);
        $nextAction = ($dispatchable && $canDispatch && in_array($status, ['pending', 'partial'], true))
            ? [
                'label' => $status === 'partial' ? 'Dispatch Remaining' : 'Dispatch DO',
                'href' => '/inventory/movements/delivery-orders/create?so_id='.$so->id,
            ]
            : null;

        $step = [
            'key' => 'delivery',
            'icon_key' => 'truck',
            'label' => 'Delivery Order',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestDo?->dispatched_at?->toIso8601String(),
            'actor_name' => $latestDo?->dispatcher?->full_name,
            'actor_avatar_data_url' => $latestDo?->dispatcher?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $postedDos->map(fn (DeliveryOrder $d): array => [
                'id' => $d->id,
                'number' => $d->do_number,
                'status' => $d->status,
                'href' => '/inventory/movements/delivery-orders/'.$d->id,
                'is_current' => $currentDocumentId === $d->id,
                'meta' => $this->support->shortDate($d->dispatched_at),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        $resolver = $this->support->stageResolver();
        $responsibility = ($tenant instanceof Tenant && $resolver !== null)
            ? $resolver->resolveDeliveryStage($tenant, $so, $status, $actor)
            : null;

        return $this->support->attachStageMetadata($step, $tenant, 'SALES_ORDER', $so->id, 'delivery', $actor, $responsibility);
    }

    /** @return array<string, mixed> */
    public function buildStandaloneQuotationTrace(SalesQuotation $sq, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $sq->loadMissing(['creator:id,full_name,avatar_data_url']);
        $tenant = $this->support->resolveTraceTenant($tenant, $sq->tenant_id, $sq->exists);

        $quotationStep = $this->buildQuotationStep($sq, true, $sq->id, $tenant, $actor);
        $isTerminalSq = in_array($sq->status, ['CANCELLED', 'REJECTED', 'EXPIRED'], true);
        $terminalLabel = $this->support->statusLabel($sq->status);
        $downstreamStatus = $isTerminalSq ? 'cancelled' : 'pending';
        $closedExplainer = sprintf('Closed because %s was %s.', $sq->quotation_number, strtolower($terminalLabel));

        $steps = [
            $quotationStep,
            $this->support->makePlaceholderStep(
                key: 'so',
                iconKey: 'file-text',
                label: 'Sales Order',
                status: $downstreamStatus,
                statusLabel: $isTerminalSq ? 'Closed' : 'Awaiting Conversion',
                metricText: $isTerminalSq ? 'Not converted' : 'Not converted yet',
                explainer: $isTerminalSq ? $closedExplainer : 'Convert this Quotation into a Sales Order once the customer accepts.',
            ),
            $this->support->makePlaceholderStep(
                key: 'delivery',
                iconKey: 'truck',
                label: 'Delivery',
                status: $downstreamStatus,
                statusLabel: $isTerminalSq ? 'Closed' : 'Pending',
                metricText: null,
                explainer: $isTerminalSq ? $closedExplainer : 'Delivery Order dispatch unlocks after the Sales Order is confirmed.',
            ),
            $this->support->makePlaceholderStep(
                key: 'invoice',
                iconKey: 'receipt',
                label: 'Sales Invoice',
                status: $downstreamStatus,
                statusLabel: $isTerminalSq ? 'Closed' : 'Pending',
                metricText: null,
                explainer: $isTerminalSq ? $closedExplainer : 'Sales Invoice issuance unlocks once the Sales Order is confirmed.',
            ),
            $this->support->makePlaceholderStep(
                key: 'ar_settlement',
                iconKey: 'wallet',
                label: 'AR Settlement',
                status: $downstreamStatus,
                statusLabel: $isTerminalSq ? 'Closed' : 'Pending',
                metricText: null,
                explainer: $isTerminalSq ? $closedExplainer : 'Accounts Receivable verification unlocks once a Sales Invoice is issued.',
            ),
        ];

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standard',
            'current_stage_key' => 'quotation',
            'current_document_id' => $sq->id,
            'progress_percent' => $this->support->progressPercent($steps),
            'summary_text' => $isTerminalSq
                ? sprintf('%s (%s) · Closed.', $sq->quotation_number, $terminalLabel)
                : sprintf('%s (%s) · Awaiting conversion to Sales Order.', $sq->quotation_number, $terminalLabel),
            'steps' => $steps,
        ];
    }
}
