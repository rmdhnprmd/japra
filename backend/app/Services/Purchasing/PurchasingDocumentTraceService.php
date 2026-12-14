<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

final class PurchasingDocumentTraceService extends AbstractDocumentTraceService
{
    private readonly PurchasingPoAndGrnTraceStepBuilder $poAndGrnStepBuilder;

    private readonly PurchasingBillTraceStepBuilder $billStepBuilder;

    private readonly PurchasingPaymentTraceStepBuilder $paymentStepBuilder;

    private readonly PurchasingStandaloneBillTraceBuilder $standaloneBillTraceBuilder;

    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);

        $this->poAndGrnStepBuilder = new PurchasingPoAndGrnTraceStepBuilder($accessGuard, $stageResponsibilityResolver, $reminderService);
        $this->billStepBuilder = new PurchasingBillTraceStepBuilder($accessGuard, $stageResponsibilityResolver, $reminderService);
        $this->paymentStepBuilder = new PurchasingPaymentTraceStepBuilder($accessGuard, $stageResponsibilityResolver, $reminderService);
        $this->standaloneBillTraceBuilder = new PurchasingStandaloneBillTraceBuilder($this->billStepBuilder, $accessGuard, $stageResponsibilityResolver, $reminderService);
    }

    /** @return array<string, mixed> */
    public function forPurchaseOrder(PurchaseOrder $po, ?User $actor = null): array
    {
        $po = $this->loadOrderGraph($po);

        return $this->buildStandardTrace($po, 'po', $po->id, null, $this->resolveActor($actor));
    }

    /** @return array<string, mixed> */
    public function forGrn(GoodsReceivedNote $grn, ?User $actor = null): array
    {
        $po = $this->resolveFullPurchaseOrder($grn->purchaseOrder, (string) $grn->tenant_id, $grn->purchase_order_id);

        if ($po instanceof PurchaseOrder) {
            $po = $this->loadOrderGraph($po);

            return $this->buildStandardTrace($po, 'grn', $grn->id, null, $this->resolveActor($actor));
        }

        return $this->poAndGrnStepBuilder->buildStandaloneGrnTrace($grn);
    }

    /** @return array<string, mixed> */
    public function forSupplierBill(SupplierBill $bill, ?User $actor = null, bool $forFinanceApView = false): array
    {
        $resolvedActor = $this->resolveActor($actor);
        $currentStageKey = ($forFinanceApView && in_array($bill->status, PurchasingBillTraceStepBuilder::PAYABLE_BILL_STATUSES, true))
            ? 'payment'
            : 'bill';

        if ($bill->purchase_order_id !== null) {
            $po = $this->resolveFullPurchaseOrder($bill->purchaseOrder, (string) $bill->tenant_id, $bill->purchase_order_id);

            if ($po instanceof PurchaseOrder) {
                $po = $this->loadOrderGraph($po);

                return $this->buildStandardTrace($po, $currentStageKey, $bill->id, $bill, $resolvedActor, $forFinanceApView);
            }
        }

        return $this->standaloneBillTraceBuilder->build($bill, $resolvedActor, $forFinanceApView);
    }

    private function resolveFullPurchaseOrder(?PurchaseOrder $po, string $tenantId, ?string $poId): ?PurchaseOrder
    {
        if ($po instanceof PurchaseOrder) {
            $attrs = $po->getAttributes();
            $hasRequiredAttrs = array_key_exists('status', $attrs) && array_key_exists('total_amount', $attrs);
            if ($hasRequiredAttrs || ! $po->exists) {
                return $po;
            }
        }

        if ($poId === null) {
            return null;
        }

        return PurchaseOrder::query()
            ->where('tenant_id', $tenantId)
            ->find($poId);
    }

    private function loadOrderGraph(PurchaseOrder $po): PurchaseOrder
    {
        $relations = [
            'creator:id,full_name,avatar_data_url',
            'approver:id,full_name,avatar_data_url',
            'lines:id,purchase_order_id,ordered_qty,received_qty',
            'grns' => static function ($query): void {
                $query->with(['receiver:id,full_name,avatar_data_url', 'reverser:id,full_name,avatar_data_url', 'lines:id,goods_received_note_id,received_qty,damaged_qty'])
                    ->orderBy('received_at');
            },
            'supplierBills' => static function ($query): void {
                $query->with(['creator:id,full_name,avatar_data_url', 'verifier:id,full_name,avatar_data_url', 'approver:id,full_name,avatar_data_url', 'payer:id,full_name,avatar_data_url'])
                    ->orderBy('created_at');
            },
        ];

        if ($po->exists) {
            $relations[] = 'branch:id,timezone';
        }

        $po->loadMissing($relations);

        return $po;
    }

    /** @return array<string, mixed> */
    private function buildStandardTrace(
        PurchaseOrder $po,
        string $currentStageKey,
        string $currentDocumentId,
        ?SupplierBill $focusedBill = null,
        ?User $actor = null,
        bool $forFinanceApView = false,
    ): array {
        $tenant = $po->exists ? $this->resolveTenantModel($po->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $po->relationLoaded('branch') ? $po->branch?->timezone : null,
            $tenant?->default_timezone,
        );
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->loadActiveApprovals(
                $tenant->id,
                array_merge([$po->id], $po->supplierBills->pluck('id')->all()),
            )
            : [];

        $poStep = $this->poAndGrnStepBuilder->buildPoStep($po, $currentStageKey === 'po', $currentDocumentId, $tenant, $actor, $activeApprovals, $timezone);
        $grnStep = $this->poAndGrnStepBuilder->buildGrnStep($po, $currentStageKey === 'grn', $currentDocumentId, $actor, $tenant, $timezone);
        [$billStep, $billStageStatus, $payableBills] = $this->billStepBuilder->buildBillStep($po, $currentStageKey === 'bill', $currentDocumentId, $focusedBill, $actor, $tenant, $activeApprovals, $forFinanceApView);
        $paymentStep = $this->paymentStepBuilder->buildPaymentStep($po, $billStageStatus, $payableBills, $actor, $focusedBill, $tenant, $activeApprovals, $forFinanceApView, $currentStageKey === 'payment');

        $steps = [$poStep, $grnStep, $billStep, $paymentStep];
        $progressPercent = $this->computeProgressPercent($steps);

        $summaryParts = [
            sprintf('%s %s', $po->po_number, strtolower($poStep['status_label'])),
            $grnStep['metric_text'] ?: $grnStep['status_label'],
            $billStep['status'] === 'pending'
                ? 'Awaiting Supplier Bill'
                : sprintf('Bills: %s', $billStep['status_label']),
        ];

        if ($paymentStep['status'] === 'completed') {
            $summaryParts[] = 'Fully Paid';
        } elseif ($paymentStep['status'] === 'partial') {
            $summaryParts[] = 'Partially Paid';
        }

        $sla = match ($currentStageKey) {
            'po' => $this->resolveDocumentSla(
                $po->tenant_id,
                ['PO', 'PURCHASE_ORDER'],
                $po->id,
                $tenant?->default_timezone,
            ),
            'bill', 'payment' => $focusedBill instanceof SupplierBill
                ? $this->resolveDocumentSla(
                    $focusedBill->tenant_id,
                    ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'],
                    $focusedBill->id,
                    $tenant?->default_timezone,
                )
                : null,
            default => null,
        };

        return [
            'flow_key' => 'purchasing_p2p',
            'flow_variant' => 'standard',
            'current_stage_key' => $currentStageKey,
            'current_document_id' => $currentDocumentId,
            'progress_percent' => $progressPercent,
            'summary_text' => implode(' · ', $summaryParts),
            'sla' => $sla,
            'steps' => $steps,
        ];
    }
}
