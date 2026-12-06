<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\DeliveryOrder;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;
use Illuminate\Support\Collection;

final class SalesDocumentTraceService extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?SalesStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /** @return array<string, mixed> */
    public function forQuotation(SalesQuotation $sq, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        if ($sq->converted_sales_order_id !== null) {
            $so = $this->resolveFullSalesOrder($sq->convertedSalesOrder, (string) $sq->tenant_id, $sq->converted_sales_order_id);
            if ($so instanceof SalesOrder) {
                $so = $this->loadOrderGraph($so);

                return $this->buildStandardO2cTrace($so, 'quotation', $sq->id, $sq, null, $resolvedActor);
            }
        }

        return $this->buildStandaloneQuotationTrace($sq, $resolvedActor);
    }

    /** @return array<string, mixed> */
    public function forSalesOrder(SalesOrder $so, ?User $actor = null): array
    {
        $so = $this->loadOrderGraph($so);

        return $this->buildStandardO2cTrace($so, 'so', $so->id, $so->salesQuotation, null, $this->resolveActor($actor));
    }

    /** @return array<string, mixed> */
    public function forSalesInvoice(SalesInvoice $invoice, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        if ($invoice->sales_order_id !== null) {
            $so = $this->resolveFullSalesOrder($invoice->salesOrder, (string) $invoice->tenant_id, $invoice->sales_order_id);
            if ($so instanceof SalesOrder) {
                $so = $this->loadOrderGraph($so);

                return $this->buildStandardO2cTrace($so, 'invoice', $invoice->id, $so->salesQuotation, $invoice, $resolvedActor);
            }
        }

        return $this->buildStandaloneInvoiceTrace($invoice, $resolvedActor);
    }

    /** @return array<string, mixed> */
    public function forCreditNote(CreditNote $cn, ?User $actor = null): array
    {
        $resolvedActor = $this->resolveActor($actor);

        $cn->loadMissing([
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'returnReceiver:id,full_name,avatar_data_url',
            'poster:id,full_name,avatar_data_url',
            'lines:id,credit_note_id,return_condition,qty',
            'salesInvoice:id,invoice_number,status,total_amount,created_at',
        ]);

        $tenant = $cn->exists ? $this->resolveTenantModel($cn->tenant_id) : null;
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$cn->id])
            : [];

        $needsPhysicalReceipt = $this->stageResponsibilityResolver !== null
            ? $this->stageResponsibilityResolver->needsPhysicalReceipt($cn)
            : $cn->lines->contains(static fn ($line): bool => in_array((string) $line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true));

        $invoice = $cn->salesInvoice;
        $sourceInvoiceStep = [
            'key' => 'source_invoice',
            'icon_key' => 'receipt',
            'label' => 'Source Invoice',
            'status' => 'completed',
            'status_label' => $invoice instanceof SalesInvoice ? $this->humanizeStatus($invoice->status) : 'Linked',
            'timestamp' => $invoice?->created_at?->toIso8601String(),
            'actor_name' => null,
            'metric_text' => $invoice instanceof SalesInvoice ? $this->formatIdr((float) $invoice->total_amount) : null,
            'explainer_text' => $invoice instanceof SalesInvoice
                ? sprintf('Credit Note %s references Sales Invoice %s.', $cn->cn_number, $invoice->invoice_number)
                : sprintf('Credit Note %s is linked to a source Sales Invoice.', $cn->cn_number),
            'is_current_stage' => false,
            'documents' => $invoice instanceof SalesInvoice ? [[
                'id' => $invoice->id,
                'number' => $invoice->invoice_number,
                'status' => $invoice->status,
                'href' => '/sales/invoices/'.$invoice->id,
                'is_current' => false,
                'meta' => $this->formatShortDate($invoice->created_at),
            ]] : [],
            'next_action' => null,
        ];

        $approvalStatus = match ($cn->status) {
            'APPROVED', 'POSTED' => 'completed',
            'REJECTED', 'CANCELLED' => 'cancelled',
            default => 'active',
        };
        $approvalIsCurrent = in_array($cn->status, ['DRAFT', 'PENDING_APPROVAL', 'REJECTED', 'CANCELLED'], true);

        $cnApprovalStep = [
            'key' => 'cn_approval',
            'icon_key' => 'file-text',
            'label' => 'Credit Note Approval',
            'status' => $approvalStatus,
            'status_label' => $this->humanizeStatus($cn->status),
            'timestamp' => $cn->created_at?->toIso8601String(),
            'actor_name' => $cn->approver?->full_name ?? $cn->creator?->full_name,
            'actor_avatar_data_url' => ($cn->approver ?? $cn->creator)?->avatar_data_url,
            'metric_text' => sprintf('%d %s · %s', $cn->lines->count(), $cn->lines->count() === 1 ? 'line' : 'lines', $this->formatIdr((float) $cn->total_amount)),
            'explainer_text' => match ($approvalStatus) {
                'completed' => sprintf('%s has been approved for return processing.', $cn->cn_number),
                'cancelled' => sprintf('%s was %s and will not proceed further.', $cn->cn_number, strtolower($this->humanizeStatus($cn->status))),
                default => $cn->status === 'PENDING_APPROVAL'
                    ? sprintf('%s is awaiting management approval.', $cn->cn_number)
                    : sprintf('%s is in draft. Submit for approval to continue.', $cn->cn_number),
            },
            'is_current_stage' => $approvalIsCurrent,
            'documents' => [[
                'id' => $cn->id,
                'number' => $cn->cn_number,
                'status' => $cn->status,
                'href' => '/sales/credit-notes/'.$cn->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($cn->created_at),
            ]],
            'next_action' => null,
        ];

        $cnApprovalResp = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveCnApprovalStage($tenant, $cn, $resolvedActor, $activeApprovals)
            : null;
        $cnApprovalStep = $this->attachResponsibilityAndReminder($cnApprovalStep, $tenant, 'CREDIT_NOTE', $cn->id, 'cn_approval', $resolvedActor, $cnApprovalResp);

        $steps = [$sourceInvoiceStep, $cnApprovalStep];
        $currentStageKey = $approvalIsCurrent ? 'cn_approval' : 'cn_posting';

        if ($needsPhysicalReceipt) {
            $returnReceived = $cn->status === 'POSTED' || ($cn->status === 'APPROVED' && $cn->return_received_at !== null);
            $returnActive = $cn->status === 'APPROVED' && $cn->return_received_at === null;
            $returnStatus = $returnReceived ? 'completed' : ($returnActive ? 'active' : 'pending');
            if ($returnActive) {
                $currentStageKey = 'return_receipt';
            }

            $canReceiveReturn = $this->canOfferAction($resolvedActor, ['inventory.receive_stock'], true);
            $returnStep = [
                'key' => 'return_receipt',
                'icon_key' => 'package',
                'label' => 'Return Goods Receipt',
                'status' => $returnStatus,
                'status_label' => $returnReceived ? 'Received' : ($returnActive ? 'Awaiting Receipt' : 'Pending'),
                'timestamp' => $cn->return_received_at?->toIso8601String(),
                'actor_name' => $cn->returnReceiver?->full_name,
                'actor_avatar_data_url' => $cn->returnReceiver?->avatar_data_url,
                'metric_text' => sprintf('%s qty returned', $this->formatQty((float) $cn->lines->sum('qty'))),
                'explainer_text' => match ($returnStatus) {
                    'completed' => 'Returned goods have been inspected and received by Warehouse.',
                    'active' => 'Credit Note is approved. Warehouse must receive physical returned goods before Finance posting.',
                    default => 'Warehouse return receipt unlocks after Credit Note approval.',
                },
                'is_current_stage' => $returnActive,
                'documents' => [],
                'next_action' => ($returnActive && $canReceiveReturn) ? [
                    'label' => 'Open Warehouse Movements',
                    'href' => '/inventory/movements',
                ] : null,
            ];

            $returnResp = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
                ? $this->stageResponsibilityResolver->resolveCnReturnReceiptStage($tenant, $cn, $resolvedActor)
                : null;
            $returnStep = $this->attachResponsibilityAndReminder($returnStep, $tenant, 'CREDIT_NOTE', $cn->id, 'return_receipt', $resolvedActor, $returnResp);
            $steps[] = $returnStep;
        }

        $postingReady = $cn->status === 'APPROVED' && (! $needsPhysicalReceipt || $cn->return_received_at !== null);
        $postingStatus = match (true) {
            $cn->status === 'POSTED' => 'completed',
            $postingReady => 'active',
            default => 'pending',
        };
        if ($cn->status === 'POSTED' || $postingReady) {
            $currentStageKey = 'cn_posting';
        }

        $postingStep = [
            'key' => 'cn_posting',
            'icon_key' => 'wallet',
            'label' => 'Finance Posting',
            'status' => $postingStatus,
            'status_label' => $cn->status === 'POSTED' ? 'Posted' : ($postingReady ? 'Ready to Post' : 'Pending'),
            'timestamp' => $cn->posted_at?->toIso8601String(),
            'actor_name' => $cn->poster?->full_name,
            'actor_avatar_data_url' => $cn->poster?->avatar_data_url,
            'metric_text' => $this->formatIdr((float) $cn->total_amount),
            'explainer_text' => match ($postingStatus) {
                'completed' => sprintf('Reversal journal entry for %s has been posted to Finance.', $cn->cn_number),
                'active' => 'Ready for Finance to post the AR reversal journal entry.',
                default => $needsPhysicalReceipt
                    ? 'Finance posting unlocks after Warehouse receives the returned goods.'
                    : 'Finance posting unlocks after Credit Note approval.',
            },
            'is_current_stage' => $currentStageKey === 'cn_posting',
            'documents' => [],
            'next_action' => null,
        ];

        $postingResp = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveCnPostingStage($tenant, $cn, $resolvedActor)
            : null;
        $postingStep = $this->attachResponsibilityAndReminder($postingStep, $tenant, 'CREDIT_NOTE', $cn->id, 'cn_posting', $resolvedActor, $postingResp);
        $steps[] = $postingStep;

        return [
            'flow_key' => 'sales_credit_note',
            'flow_variant' => $needsPhysicalReceipt ? 'standard' : 'price_adjustment',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $cn->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf(
                '%s · %s · %s',
                $cn->cn_number,
                $this->humanizeStatus($cn->status),
                $this->formatIdr((float) $cn->total_amount),
            ),
            'sla' => $this->resolveDocumentSla(
                $cn->tenant_id,
                ['CREDIT_NOTE'],
                $cn->id,
                $tenant?->default_timezone,
            ),
            'steps' => $steps,
        ];
    }

    private function resolveFullSalesOrder(?SalesOrder $so, string $tenantId, ?string $soId): ?SalesOrder
    {
        if ($so instanceof SalesOrder) {
            $attrs = $so->getAttributes();
            $hasRequiredAttrs = array_key_exists('status', $attrs) && array_key_exists('total_amount', $attrs);
            if ($hasRequiredAttrs || ! $so->exists) {
                return $so;
            }
        }

        if ($soId === null || $soId === '') {
            return null;
        }

        return SalesOrder::query()
            ->where('tenant_id', $tenantId)
            ->find($soId);
    }

    private function loadOrderGraph(SalesOrder $so): SalesOrder
    {
        $so->loadMissing([
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'salesQuotation:id,tenant_id,branch_id,quotation_number,status,total_amount,converted_sales_order_id,sent_at,created_by,created_at',
            'salesQuotation.creator:id,full_name,avatar_data_url',
            'lines:id,sales_order_id,ordered_qty,delivered_qty',
            'deliveryOrders' => static function ($query): void {
                $query->with(['dispatcher:id,full_name,avatar_data_url', 'lines:id,delivery_order_id,dispatched_qty'])
                    ->orderBy('dispatched_at');
            },
            'salesInvoices' => static function ($query): void {
                $query->with([
                    'creator:id,full_name,avatar_data_url',
                    'verifier:id,full_name,avatar_data_url',
                    'salesOrder:id,approved_by',
                    'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,created_at',
                ])->orderBy('created_at');
            },
        ]);

        return $so;
    }

    /** @return array<string, mixed> */
    private function buildStandardO2cTrace(
        SalesOrder $so,
        string $currentStageKey,
        string $currentDocumentId,
        ?SalesQuotation $quotation = null,
        ?SalesInvoice $focusedInvoice = null,
        ?User $actor = null,
    ): array {
        $tenant = $so->exists ? $this->resolveTenantModel($so->tenant_id) : null;
        $subjectIds = array_merge([$so->id], $so->salesInvoices->pluck('id')->all());
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, $subjectIds)
            : [];

        $steps = [];

        $resolvedQuotation = $quotation ?? $so->salesQuotation;
        if ($resolvedQuotation instanceof SalesQuotation) {
            $steps[] = $this->buildQuotationStep($resolvedQuotation, $currentStageKey === 'quotation', $currentDocumentId, $tenant, $actor);
        }

        $soStep = $this->buildSoStep($so, $currentStageKey === 'so', $currentDocumentId, $tenant, $actor, $activeApprovals);
        $deliveryStep = $this->buildDeliveryStep($so, $actor, $tenant);
        [$invoiceStep, $issuedInvoices] = $this->buildInvoiceStep($so, $currentStageKey === 'invoice', $currentDocumentId, $focusedInvoice, $actor, $tenant);
        $arStep = $this->buildArStep($so, $issuedInvoices, $currentStageKey, $currentDocumentId, $focusedInvoice, $actor, $tenant, $activeApprovals);

        $steps[] = $soStep;
        $steps[] = $deliveryStep;
        $steps[] = $invoiceStep;
        $steps[] = $arStep;

        $summaryParts = [
            sprintf('%s %s', $so->so_number, strtolower($soStep['status_label'])),
            $deliveryStep['metric_text'] ?: $deliveryStep['status_label'],
            $invoiceStep['status'] === 'pending'
                ? 'Awaiting Sales Invoice'
                : sprintf('Invoice: %s', $invoiceStep['status_label']),
        ];

        if ($arStep['status'] === 'completed') {
            $summaryParts[] = 'AR Settled';
        } elseif ($arStep['status'] === 'partial') {
            $summaryParts[] = 'Partially Settled';
        }

        $sla = match ($currentStageKey) {
            'so' => $this->resolveDocumentSla(
                $so->tenant_id,
                ['SO', 'SALES_ORDER'],
                $so->id,
                $tenant?->default_timezone,
            ),
            'invoice', 'ar_settlement' => $focusedInvoice instanceof SalesInvoice
                ? $this->resolveDocumentSla(
                    $focusedInvoice->tenant_id,
                    ['AR_VERIFICATION'],
                    $focusedInvoice->id,
                    $tenant?->default_timezone,
                )
                : null,
            default => null,
        };

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $currentDocumentId,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => implode(' · ', $summaryParts),
            'sla' => $sla,
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildQuotationStep(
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
            'status_label' => $isConverted ? 'Converted' : $this->humanizeStatus($sq->status),
            'timestamp' => ($sq->sent_at ?? $sq->created_at)?->toIso8601String(),
            'actor_name' => $sq->creator?->full_name,
            'actor_avatar_data_url' => $sq->creator?->avatar_data_url,
            'metric_text' => $this->formatIdr((float) $sq->total_amount),
            'explainer_text' => match ($status) {
                'completed' => sprintf('%s has been converted into a Sales Order.', $sq->quotation_number),
                'cancelled' => sprintf('%s is %s and closed.', $sq->quotation_number, strtolower($this->humanizeStatus($sq->status))),
                default => sprintf('%s is %s and awaiting conversion to a Sales Order.', $sq->quotation_number, strtolower($this->humanizeStatus($sq->status))),
            },
            'is_current_stage' => $isCurrentStage,
            'documents' => [[
                'id' => $sq->id,
                'number' => $sq->quotation_number,
                'status' => $sq->status,
                'href' => '/sales/quotations/'.$sq->id,
                'is_current' => $currentDocumentId === $sq->id,
                'meta' => $this->formatShortDate($sq->created_at),
            ]],
            'next_action' => null,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveQuotationStage($tenant, $sq, $actor)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'SALES_QUOTATION', $sq->id, 'quotation', $actor, $responsibility);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildSoStep(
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
        $totalFormatted = $this->formatIdr((float) $so->total_amount);

        $explainer = match ($status) {
            'completed' => sprintf('%s has been confirmed and authorized for fulfillment.', $so->so_number),
            'cancelled' => sprintf('%s was %s and will not proceed further.', $so->so_number, strtolower($this->humanizeStatus($so->status))),
            default => $so->status === 'PENDING_APPROVAL'
                ? sprintf('%s has been submitted and is awaiting management approval.', $so->so_number)
                : sprintf('%s is in draft. Review terms and submit for confirmation/approval.', $so->so_number),
        };

        $step = [
            'key' => 'so',
            'icon_key' => 'file-text',
            'label' => 'Sales Order',
            'status' => $status,
            'status_label' => $this->humanizeStatus($so->status),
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
                'meta' => $this->formatShortDate($so->confirmed_at ?? $so->created_at),
            ]],
            'next_action' => null,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveSoStage($tenant, $so, $actor, $activeApprovals)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'SALES_ORDER', $so->id, 'so', $actor, $responsibility);
    }

    /** @return array<string, mixed> */
    private function buildDeliveryStep(
        SalesOrder $so,
        ?User $actor = null,
        ?Tenant $tenant = null,
    ): array {
        /** @var Collection<int, DeliveryOrder> $dos */
        $dos = $so->deliveryOrders;
        $postedDos = $dos->filter(static fn (DeliveryOrder $d): bool => $d->status !== 'CANCELLED')->values();

        $orderedQty = (float) $so->lines->sum('ordered_qty');
        $deliveredQty = (float) $so->lines->sum('delivered_qty');
        $remainingQty = max(0.0, round($orderedQty - $deliveredQty, 4));
        $isFullyDelivered = ($orderedQty > 0 && $remainingQty <= 0.0001)
            || (in_array($so->status, ['DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true) && $postedDos->isNotEmpty());

        if ($postedDos->isNotEmpty() && $isFullyDelivered) {
            $status = 'completed';
            $statusLabel = 'Delivered';
        } elseif ($postedDos->isNotEmpty() || $deliveredQty > 0) {
            $status = 'partial';
            $statusLabel = 'Partially Delivered';
        } else {
            $status = 'pending';
            $statusLabel = 'Awaiting Dispatch';
        }

        $latestDo = $postedDos->last();
        $dispatchable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED'], true);

        $metricText = match ($status) {
            'completed', 'partial' => sprintf('%s/%s qty dispatched (%d DO)', $this->formatQty($deliveredQty), $this->formatQty($orderedQty), $postedDos->count()),
            default => sprintf('0/%s qty dispatched', $this->formatQty($orderedQty)),
        };

        $explainer = match ($status) {
            'completed' => sprintf('All ordered quantities (%s) have been dispatched across %d Delivery Order(s).', $this->formatQty($orderedQty), $postedDos->count()),
            'partial' => sprintf('%s of %s ordered units dispatched. %s units remaining.', $this->formatQty($deliveredQty), $this->formatQty($orderedQty), $this->formatQty($remainingQty)),
            default => $dispatchable
                ? 'Sales Order is confirmed and ready for Warehouse outbound dispatch.'
                : 'Warehouse dispatch unlocks once the Sales Order is confirmed.',
        };

        $canDispatch = $this->canOfferAction($actor, ['inventory.dispatch_outbound'], true);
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
            'is_current_stage' => false,
            'documents' => $postedDos->map(fn (DeliveryOrder $d): array => [
                'id' => $d->id,
                'number' => $d->do_number,
                'status' => $d->status,
                'href' => '/inventory/movements',
                'is_current' => false,
                'meta' => $this->formatShortDate($d->dispatched_at),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveDeliveryStage($tenant, $so, $status, $actor)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'SALES_ORDER', $so->id, 'delivery', $actor, $responsibility);
    }

    /**
     * @return array{0: array<string, mixed>, 1: Collection<int, SalesInvoice>}
     */
    private function buildInvoiceStep(
        SalesOrder $so,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?SalesInvoice $focusedInvoice = null,
        ?User $actor = null,
        ?Tenant $tenant = null,
    ): array {
        /** @var Collection<int, SalesInvoice> $allInvoices */
        $allInvoices = $so->salesInvoices;
        $activeInvoices = $allInvoices->filter(
            static fn (SalesInvoice $inv): bool => ! in_array($inv->status, ['VOIDED', 'CANCELLED'], true),
        )->values();
        $issuedInvoices = $activeInvoices->filter(
            static fn (SalesInvoice $inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true),
        )->values();

        $soTotal = (float) $so->total_amount;
        $issuedTotal = (float) $issuedInvoices->sum('total_amount');

        if ($activeInvoices->isEmpty()) {
            $status = 'pending';
            $statusLabel = 'Not Invoiced';
        } elseif ($issuedInvoices->isEmpty()) {
            $status = 'active';
            $statusLabel = 'Draft';
        } elseif (($issuedTotal + 0.01) < $soTotal && ! in_array($so->status, ['INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
            $status = 'partial';
            $statusLabel = 'Partially Invoiced';
        } else {
            $status = 'completed';
            $statusLabel = 'Issued';
        }

        $latestInvoice = $activeInvoices->last() ?? $focusedInvoice;
        $invoiceable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true);

        $metricText = match ($status) {
            'completed' => sprintf('%d %s · %s', $issuedInvoices->count(), $issuedInvoices->count() === 1 ? 'invoice' : 'invoices', $this->formatIdr($issuedTotal)),
            'partial' => sprintf('%s of %s invoiced', $this->formatIdr($issuedTotal), $this->formatIdr($soTotal)),
            'active' => sprintf('%d draft %s', $activeInvoices->count(), $activeInvoices->count() === 1 ? 'invoice' : 'invoices'),
            default => 'Awaiting invoice issuance',
        };

        $explainer = match ($status) {
            'completed' => sprintf('Sales billing is issued for %s.', $this->formatIdr($issuedTotal)),
            'partial' => sprintf('Issued invoices total %s of %s Sales Order value.', $this->formatIdr($issuedTotal), $this->formatIdr($soTotal)),
            'active' => 'Draft Sales Invoice exists and is awaiting issuance.',
            default => $invoiceable
                ? 'Issue a Sales Invoice to recognize revenue and start Accounts Receivable collection.'
                : 'Invoicing unlocks once the Sales Order is confirmed.',
        };

        $visibleInvoices = $activeInvoices;
        if ($focusedInvoice instanceof SalesInvoice && in_array($focusedInvoice->status, ['VOIDED', 'CANCELLED'], true)) {
            $visibleInvoices = $visibleInvoices->push($focusedInvoice)->unique('id')->values();
        }

        $canCreateInvoice = $this->canOfferAction($actor, ['sales.create_invoice'], true);
        $nextAction = ($invoiceable && $canCreateInvoice && in_array($status, ['pending', 'partial'], true))
            ? [
                'label' => 'Create Invoice',
                'href' => '/sales/invoices/create?so_id='.$so->id,
            ]
            : null;

        $step = [
            'key' => 'invoice',
            'icon_key' => 'receipt',
            'label' => 'Sales Invoice',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestInvoice?->created_at?->toIso8601String(),
            'actor_name' => $latestInvoice?->creator?->full_name,
            'actor_avatar_data_url' => $latestInvoice?->creator?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $visibleInvoices->map(fn (SalesInvoice $inv): array => [
                'id' => $inv->id,
                'number' => $inv->invoice_number,
                'status' => $inv->status,
                'href' => '/sales/invoices/'.$inv->id,
                'is_current' => $currentDocumentId === $inv->id,
                'meta' => $this->humanizeStatus($inv->status),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveInvoiceStage($tenant, $so, $status, $actor)
            : null;

        $step = $this->attachResponsibilityAndReminder($step, $tenant, 'SALES_ORDER', $so->id, 'invoice', $actor, $responsibility);

        return [$step, $issuedInvoices];
    }

    /**
     * @param  Collection<int, SalesInvoice>  $issuedInvoices
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildArStep(
        SalesOrder $so,
        Collection $issuedInvoices,
        string $currentStageKey,
        string $currentDocumentId,
        ?SalesInvoice $focusedInvoice = null,
        ?User $actor = null,
        ?Tenant $tenant = null,
        array $activeApprovals = [],
    ): array {
        $totalAmount = (float) $issuedInvoices->sum('total_amount');
        $paidAmount = (float) $issuedInvoices->sum('paid_amount');
        $creditedAmount = (float) $issuedInvoices->sum('credited_amount');
        $settledAmount = $paidAmount + $creditedAmount;
        $openBalance = max(0.0, round($totalAmount - $settledAmount, 2));

        if ($issuedInvoices->isNotEmpty() && $openBalance <= 0.01) {
            $status = 'completed';
            $statusLabel = 'Settled';
        } elseif ($issuedInvoices->isNotEmpty() && $settledAmount > 0.0) {
            $status = 'partial';
            $statusLabel = 'Partially Settled';
        } else {
            $status = 'pending';
            $statusLabel = $issuedInvoices->isNotEmpty() ? 'Awaiting AR Verification' : 'Unbilled';
        }

        $latestVerified = $issuedInvoices
            ->filter(static fn (SalesInvoice $inv): bool => $inv->ar_verified_at !== null)
            ->sortBy('ar_verified_at')
            ->last();

        $metricText = match ($status) {
            'completed' => sprintf('%s settled', $this->formatIdr($settledAmount)),
            'partial' => sprintf('%s / %s settled', $this->formatIdr($settledAmount), $this->formatIdr($totalAmount)),
            default => $issuedInvoices->isNotEmpty()
                ? sprintf('%s open AR', $this->formatIdr($openBalance))
                : 'No open AR yet',
        };

        $explainer = match ($status) {
            'completed' => sprintf('All issued invoices for %s have been settled in full.', $so->so_number),
            'partial' => sprintf('%s settled (%s remaining open AR balance).', $this->formatIdr($settledAmount), $this->formatIdr($openBalance)),
            default => $issuedInvoices->isNotEmpty()
                ? sprintf('%s is awaiting Accounts Receivable verification.', $this->formatIdr($openBalance))
                : 'AR verification unlocks after a Sales Invoice is issued.',
        };

        $linkedCreditNotes = $issuedInvoices
            ->flatMap(static fn (SalesInvoice $inv): Collection => $inv->creditNotes)
            ->filter(static fn (CreditNote $cn): bool => ! in_array($cn->status, ['CANCELLED', 'REJECTED'], true))
            ->unique('id')
            ->values();

        $openInvoices = $issuedInvoices->filter(
            static fn (SalesInvoice $inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID'], true)
                && max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 2)) > 0.01,
        )->values();

        $canonicalOpen = $this->stageResponsibilityResolver?->pickCanonicalInvoice($openInvoices, $focusedInvoice)
            ?? $openInvoices->first();

        $canVerifyAr = $this->canOfferAction($actor, ['sales.verify_ar', 'approvals.approve_level1'], false);
        $nextAction = ($canonicalOpen instanceof SalesInvoice && $canVerifyAr && $currentStageKey !== 'invoice')
            ? [
                'label' => 'Verify AR on Invoice',
                'href' => '/sales/invoices/'.$canonicalOpen->id,
            ]
            : null;

        $step = [
            'key' => 'ar_settlement',
            'icon_key' => 'wallet',
            'label' => 'AR Settlement',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestVerified?->ar_verified_at?->toIso8601String(),
            'actor_name' => $latestVerified?->verifier?->full_name,
            'actor_avatar_data_url' => $latestVerified?->verifier?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => false,
            'documents' => $linkedCreditNotes->map(fn (CreditNote $cn): array => [
                'id' => $cn->id,
                'number' => $cn->cn_number,
                'status' => $cn->status,
                'href' => '/sales/credit-notes/'.$cn->id,
                'is_current' => $currentDocumentId === $cn->id,
                'meta' => $this->humanizeStatus($cn->status),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null && $canonicalOpen instanceof SalesInvoice) {
            $resolvedAr = $this->stageResponsibilityResolver->resolveArStage($tenant, $canonicalOpen, $actor, $activeApprovals);
            $step = $this->attachResponsibilityAndReminder(
                step: $step,
                tenant: $tenant,
                documentType: $resolvedAr['document_type'] ?? 'SALES_INVOICE',
                documentId: $resolvedAr['document_id'] ?? $canonicalOpen->id,
                stageKey: 'ar_settlement',
                viewer: $actor,
                responsibility: $resolvedAr['responsibility'] ?? null,
            );
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildStandaloneQuotationTrace(SalesQuotation $sq, ?User $actor = null): array
    {
        $sq->loadMissing(['creator:id,full_name,avatar_data_url']);
        $tenant = $sq->exists ? $this->resolveTenantModel($sq->tenant_id) : null;

        $quotationStep = $this->buildQuotationStep($sq, true, $sq->id, $tenant, $actor);

        $soPendingStep = [
            'key' => 'so',
            'icon_key' => 'file-text',
            'label' => 'Sales Order',
            'status' => 'pending',
            'status_label' => 'Awaiting Conversion',
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => 'Not converted yet',
            'explainer_text' => 'Convert this Quotation into a Sales Order once the customer accepts.',
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];

        $deliveryPendingStep = [
            'key' => 'delivery',
            'icon_key' => 'truck',
            'label' => 'Delivery',
            'status' => 'pending',
            'status_label' => 'Pending',
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => null,
            'explainer_text' => 'Delivery Order dispatch unlocks after the Sales Order is confirmed.',
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];

        $invoicePendingStep = [
            'key' => 'invoice',
            'icon_key' => 'receipt',
            'label' => 'Sales Invoice',
            'status' => 'pending',
            'status_label' => 'Pending',
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => null,
            'explainer_text' => 'Sales Invoice issuance unlocks once the Sales Order is confirmed.',
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];

        $arPendingStep = [
            'key' => 'ar_settlement',
            'icon_key' => 'wallet',
            'label' => 'AR Settlement',
            'status' => 'pending',
            'status_label' => 'Pending',
            'timestamp' => null,
            'actor_name' => null,
            'metric_text' => null,
            'explainer_text' => 'Accounts Receivable verification unlocks once a Sales Invoice is issued.',
            'is_current_stage' => false,
            'documents' => [],
            'next_action' => null,
        ];

        $steps = [$quotationStep, $soPendingStep, $deliveryPendingStep, $invoicePendingStep, $arPendingStep];

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standard',
            'current_stage_key' => 'quotation',
            'current_document_id' => $sq->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => sprintf('%s (%s) · Awaiting conversion to Sales Order.', $sq->quotation_number, $this->humanizeStatus($sq->status)),
            'steps' => $steps,
        ];
    }

    /** @return array<string, mixed> */
    private function buildStandaloneInvoiceTrace(SalesInvoice $invoice, ?User $actor = null): array
    {
        $invoice->loadMissing([
            'creator:id,full_name,avatar_data_url',
            'verifier:id,full_name,avatar_data_url',
            'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,created_at',
        ]);

        $tenant = $invoice->exists ? $this->resolveTenantModel($invoice->tenant_id) : null;
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$invoice->id])
            : [];

        $invStatus = match (true) {
            in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true) => 'completed',
            in_array($invoice->status, ['VOIDED', 'CANCELLED'], true) => 'cancelled',
            default => 'active',
        };

        $totalAmount = (float) $invoice->total_amount;
        $paidAmount = (float) $invoice->paid_amount;
        $creditedAmount = (float) $invoice->credited_amount;
        $settled = $paidAmount + $creditedAmount;
        $openBalance = max(0.0, round($totalAmount - $settled, 2));

        $invoiceStep = [
            'key' => 'invoice',
            'icon_key' => 'receipt',
            'label' => 'Sales Invoice',
            'status' => $invStatus,
            'status_label' => $this->humanizeStatus($invoice->status),
            'timestamp' => $invoice->created_at?->toIso8601String(),
            'actor_name' => $invoice->creator?->full_name,
            'actor_avatar_data_url' => $invoice->creator?->avatar_data_url,
            'metric_text' => $this->formatIdr($totalAmount),
            'explainer_text' => sprintf('%s is a direct Sales Invoice (%s).', $invoice->invoice_number, strtolower($this->humanizeStatus($invoice->status))),
            'is_current_stage' => true,
            'documents' => [[
                'id' => $invoice->id,
                'number' => $invoice->invoice_number,
                'status' => $invoice->status,
                'href' => '/sales/invoices/'.$invoice->id,
                'is_current' => true,
                'meta' => $this->formatShortDate($invoice->created_at),
            ]],
            'next_action' => null,
        ];

        $isIssued = in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true);
        if ($isIssued && $openBalance <= 0.01) {
            $arStatus = 'completed';
            $arStatusLabel = 'Settled';
        } elseif ($isIssued && $settled > 0.0) {
            $arStatus = 'partial';
            $arStatusLabel = 'Partially Settled';
        } else {
            $arStatus = 'pending';
            $arStatusLabel = $isIssued ? 'Awaiting AR Verification' : 'Unbilled';
        }

        $linkedCreditNotes = $invoice->creditNotes
            ->filter(static fn (CreditNote $cn): bool => ! in_array($cn->status, ['CANCELLED', 'REJECTED'], true))
            ->values();

        $arStep = [
            'key' => 'ar_settlement',
            'icon_key' => 'wallet',
            'label' => 'AR Settlement',
            'status' => $arStatus,
            'status_label' => $arStatusLabel,
            'timestamp' => $invoice->ar_verified_at?->toIso8601String(),
            'actor_name' => $invoice->verifier?->full_name,
            'actor_avatar_data_url' => $invoice->verifier?->avatar_data_url,
            'metric_text' => match ($arStatus) {
                'completed' => sprintf('%s settled', $this->formatIdr($settled)),
                'partial' => sprintf('%s / %s settled', $this->formatIdr($settled), $this->formatIdr($totalAmount)),
                default => $isIssued ? sprintf('%s open AR', $this->formatIdr($openBalance)) : 'Awaiting issuance',
            },
            'explainer_text' => match ($arStatus) {
                'completed' => sprintf('%s has been settled in full.', $invoice->invoice_number),
                'partial' => sprintf('%s settled with %s remaining.', $this->formatIdr($settled), $this->formatIdr($openBalance)),
                default => $isIssued
                    ? 'Awaiting Accounts Receivable verification.'
                    : 'AR verification unlocks once the Sales Invoice is issued.',
            },
            'is_current_stage' => false,
            'documents' => $linkedCreditNotes->map(fn (CreditNote $cn): array => [
                'id' => $cn->id,
                'number' => $cn->cn_number,
                'status' => $cn->status,
                'href' => '/sales/credit-notes/'.$cn->id,
                'is_current' => false,
                'meta' => $this->humanizeStatus($cn->status),
            ])->values()->all(),
            'next_action' => null,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null && $isIssued && $openBalance > 0.01) {
            $resolvedAr = $this->stageResponsibilityResolver->resolveArStage($tenant, $invoice, $actor, $activeApprovals);
            $arStep = $this->attachResponsibilityAndReminder(
                step: $arStep,
                tenant: $tenant,
                documentType: $resolvedAr['document_type'] ?? 'SALES_INVOICE',
                documentId: $resolvedAr['document_id'] ?? $invoice->id,
                stageKey: 'ar_settlement',
                viewer: $actor,
                responsibility: $resolvedAr['responsibility'] ?? null,
            );
        }

        $steps = [$invoiceStep, $arStep];

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standalone',
            'current_stage_key' => 'invoice',
            'current_document_id' => $invoice->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => 'Direct Sales Invoice without a linked Sales Order.',
            'sla' => $this->resolveDocumentSla(
                $invoice->tenant_id,
                ['AR_VERIFICATION'],
                $invoice->id,
                $tenant?->default_timezone,
            ),
            'steps' => $steps,
        ];
    }
}
