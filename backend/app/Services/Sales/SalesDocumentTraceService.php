<?php

declare(strict_types=1);

namespace App\Services\Sales;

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

/**
 * Orchestrates Sales Order-to-Cash and Credit Note document trace assembly by delegating stage construction to cohesive builders.
 */
final class SalesDocumentTraceService extends AbstractDocumentTraceService
{
    private readonly SalesDocumentTraceSupport $support;

    private readonly SalesCreditNoteTraceBuilder $creditNoteBuilder;

    private readonly SalesO2cOrderStepBuilder $orderStepBuilder;

    private readonly SalesO2cBillingStepBuilder $billingStepBuilder;

    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        ?SalesStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);

        $this->support = new SalesDocumentTraceSupport($accessGuard, $stageResponsibilityResolver, $reminderService);
        $this->creditNoteBuilder = new SalesCreditNoteTraceBuilder($this->support);
        $this->orderStepBuilder = new SalesO2cOrderStepBuilder($this->support);
        $this->billingStepBuilder = new SalesO2cBillingStepBuilder($this->support);
    }

    /** @return array<string, mixed> */
    public function forQuotation(SalesQuotation $sq, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->support->resolveActorUser($actor);

        if ($sq->converted_sales_order_id !== null) {
            $so = $this->resolveFullSalesOrder($sq->convertedSalesOrder, (string) $sq->tenant_id, $sq->converted_sales_order_id);
            if ($so instanceof SalesOrder) {
                $so = $this->loadOrderGraph($so);

                return $this->buildStandardO2cTrace($so, 'quotation', $sq->id, $sq, null, $resolvedActor, $tenant);
            }
        }

        return $this->orderStepBuilder->buildStandaloneQuotationTrace($sq, $resolvedActor, $tenant);
    }

    /** @return array<string, mixed> */
    public function forSalesOrder(SalesOrder $so, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $so = $this->loadOrderGraph($so);

        return $this->buildStandardO2cTrace($so, 'so', $so->id, $so->salesQuotation, null, $this->support->resolveActorUser($actor), $tenant);
    }

    /** @return array<string, mixed> */
    public function forSalesInvoice(SalesInvoice $invoice, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->support->resolveActorUser($actor);

        if ($invoice->sales_order_id !== null) {
            $so = $this->resolveFullSalesOrder($invoice->salesOrder, (string) $invoice->tenant_id, $invoice->sales_order_id);
            if ($so instanceof SalesOrder) {
                $so = $this->loadOrderGraph($so);

                return $this->buildStandardO2cTrace($so, 'invoice', $invoice->id, $so->salesQuotation, $invoice, $resolvedActor, $tenant);
            }
        }

        return $this->billingStepBuilder->buildStandaloneInvoiceTrace($invoice, $resolvedActor, $tenant);
    }

    /** @return array<string, mixed> */
    public function forDeliveryOrder(DeliveryOrder $do, ?User $actor = null, ?Tenant $tenant = null): array
    {
        $resolvedActor = $this->support->resolveActorUser($actor);
        $so = $this->resolveFullSalesOrder($do->salesOrder, (string) $do->tenant_id, $do->sales_order_id);
        if ($so instanceof SalesOrder) {
            $so = $this->loadOrderGraph($so);

            return $this->buildStandardO2cTrace($so, 'delivery', $do->id, $so->salesQuotation, null, $resolvedActor, $tenant);
        }

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standard',
            'current_stage_key' => 'delivery',
            'current_document_id' => $do->id,
            'progress_percent' => 0,
            'summary_text' => $do->do_number,
            'sla' => null,
            'steps' => [],
        ];
    }

    /** @return array<string, mixed> */
    public function forCreditNote(CreditNote $cn, ?User $actor = null, ?Tenant $tenant = null): array
    {
        return $this->creditNoteBuilder->build($cn, $actor, $tenant);
    }

    private function resolveFullSalesOrder(?SalesOrder $so, string $tenantId, ?string $soId): ?SalesOrder
    {
        if ($so instanceof SalesOrder) {
            $attrs = $so->getAttributes();
            $hasRequiredAttrs = array_key_exists('status', $attrs)
                && array_key_exists('total_amount', $attrs)
                && array_key_exists('sales_quotation_id', $attrs)
                && array_key_exists('created_by', $attrs);
            if ($hasRequiredAttrs || ! $so->exists) {
                return $so;
            }
        }

        if ($tenantId === '' || $soId === null || $soId === '') {
            return null;
        }

        return SalesOrder::query()
            ->where('tenant_id', $tenantId)
            ->find($soId);
    }

    private function loadOrderGraph(SalesOrder $so): SalesOrder
    {
        $loadedQuotation = $so->relationLoaded('salesQuotation') ? $so->getRelation('salesQuotation') : null;
        if ($loadedQuotation instanceof SalesQuotation && $loadedQuotation->exists) {
            $attrs = $loadedQuotation->getAttributes();
            $hasRequiredQuotationAttrs = array_key_exists('status', $attrs)
                && array_key_exists('total_amount', $attrs)
                && array_key_exists('converted_sales_order_id', $attrs);
            if (! $hasRequiredQuotationAttrs) {
                $so->load([
                    'salesQuotation:id,tenant_id,branch_id,quotation_number,status,total_amount,converted_sales_order_id,sent_at,created_by,created_at',
                    'salesQuotation.creator:id,full_name,avatar_data_url',
                ]);
            }
        }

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
                    'creditNotes:id,sales_invoice_id,cn_number,status,total_amount,created_at',
                ])->orderBy('created_at');
            },
        ]);

        if ($so->relationLoaded('salesInvoices')) {
            $so->salesInvoices->each(static fn (SalesInvoice $inv): SalesInvoice => $inv->setRelation('salesOrder', $so));
        }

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
        ?Tenant $tenant = null,
    ): array {
        $tenant = $this->support->resolveTraceTenant($tenant, $so->tenant_id, $so->exists);
        $subjectIds = array_merge([$so->id], $so->salesInvoices->pluck('id')->all());
        $activeApprovals = $this->support->loadActiveApprovals($tenant, $subjectIds);

        $steps = [];

        $resolvedQuotation = $quotation ?? $so->salesQuotation;
        if ($resolvedQuotation instanceof SalesQuotation) {
            $steps[] = $this->orderStepBuilder->buildQuotationStep($resolvedQuotation, $currentStageKey === 'quotation', $currentDocumentId, $tenant, $actor);
        }

        $soStep = $this->orderStepBuilder->buildSoStep($so, $currentStageKey === 'so', $currentDocumentId, $tenant, $actor, $activeApprovals);
        $deliveryStep = $this->orderStepBuilder->buildDeliveryStep(
            $so,
            $actor,
            $tenant,
            $currentStageKey === 'delivery',
            $currentDocumentId,
        );
        [$invoiceStep, $issuedInvoices] = $this->billingStepBuilder->buildInvoiceStep($so, $currentStageKey === 'invoice', $currentDocumentId, $focusedInvoice, $actor, $tenant);
        $arStep = $this->billingStepBuilder->buildArStep($so, $issuedInvoices, $currentStageKey, $currentDocumentId, $focusedInvoice, $actor, $tenant, $activeApprovals);

        $steps[] = $soStep;
        $steps[] = $deliveryStep;
        $steps[] = $invoiceStep;
        $steps[] = $arStep;

        if ($this->support->isTerminalSo($so) && $issuedInvoices->isEmpty() && $deliveryStep['status'] === 'cancelled') {
            $summaryText = sprintf('%s %s · Closed without fulfillment', $so->so_number, strtolower((string) $soStep['status_label']));
        } else {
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

            $summaryText = implode(' · ', $summaryParts);
        }

        $sla = match ($currentStageKey) {
            'so' => $this->support->resolveSla($so->tenant_id, ['SO', 'SALES_ORDER'], $so->id, $tenant?->default_timezone),
            'invoice', 'ar_settlement' => $focusedInvoice instanceof SalesInvoice
                ? $this->support->resolveSla($focusedInvoice->tenant_id, ['AR_VERIFICATION'], $focusedInvoice->id, $tenant?->default_timezone)
                : null,
            default => null,
        };

        return [
            'flow_key' => 'sales_o2c',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $currentDocumentId,
            'progress_percent' => $this->support->progressPercent($steps),
            'summary_text' => $summaryText,
            'sla' => $sla,
            'steps' => $steps,
        ];
    }
}
