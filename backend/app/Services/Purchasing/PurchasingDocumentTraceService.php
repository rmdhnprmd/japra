<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApprovalItem;
use App\Models\GoodsReceivedNote;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;
use Illuminate\Support\Collection;

final class PurchasingDocumentTraceService extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    private const PAYABLE_BILL_STATUSES = ['APPROVED', 'PARTIALLY_PAID', 'PAID'];

    private const IN_PROGRESS_BILL_STATUSES = [
        'DRAFT',
        'SUBMITTED',
        'PENDING_VERIFICATION',
        'VERIFIED',
        'PENDING_APPROVAL',
    ];

    private const CANCELLED_BILL_STATUSES = ['CANCELLED', 'REJECTED'];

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
                            'meta' => $this->formatShortDate($grn->received_at),
                        ],
                    ],
                    'next_action' => null,
                ],
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function forSupplierBill(SupplierBill $bill, ?User $actor = null, bool $forFinanceApView = false): array
    {
        $resolvedActor = $this->resolveActor($actor);
        $currentStageKey = ($forFinanceApView && in_array($bill->status, self::PAYABLE_BILL_STATUSES, true))
            ? 'payment'
            : 'bill';

        if ($bill->purchase_order_id !== null) {
            $po = $this->resolveFullPurchaseOrder($bill->purchaseOrder, (string) $bill->tenant_id, $bill->purchase_order_id);

            if ($po instanceof PurchaseOrder) {
                $po = $this->loadOrderGraph($po);

                return $this->buildStandardTrace($po, $currentStageKey, $bill->id, $bill, $resolvedActor, $forFinanceApView);
            }
        }

        return $this->buildStandaloneBillTrace($bill, $resolvedActor, $forFinanceApView);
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
        $po->loadMissing([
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
        ]);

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
        $activeApprovals = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->loadActiveApprovals(
                $tenant->id,
                array_merge([$po->id], $po->supplierBills->pluck('id')->all()),
            )
            : [];

        $poStep = $this->buildPoStep($po, $currentStageKey === 'po', $currentDocumentId, $tenant, $actor, $activeApprovals);
        $grnStep = $this->buildGrnStep($po, $currentStageKey === 'grn', $currentDocumentId, $actor, $tenant);
        [$billStep, $billStageStatus, $payableBills] = $this->buildBillStep($po, $currentStageKey === 'bill', $currentDocumentId, $focusedBill, $actor, $tenant, $activeApprovals, $forFinanceApView);
        $paymentStep = $this->buildPaymentStep($po, $billStageStatus, $payableBills, $currentDocumentId, $actor, $focusedBill, $tenant, $activeApprovals, $forFinanceApView, $currentStageKey === 'payment');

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

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildPoStep(
        PurchaseOrder $po,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?Tenant $tenant = null,
        ?User $actor = null,
        array $activeApprovals = [],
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
                    'meta' => $this->formatShortDate($po->approved_at ?? $po->created_at),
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
    private function buildGrnStep(
        PurchaseOrder $po,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?User $actor = null,
        ?Tenant $tenant = null,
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
                    : $this->formatShortDate($g->received_at),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        $responsibility = ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null)
            ? $this->stageResponsibilityResolver->resolveGrnStage($tenant, $po, $status, $actor)
            : null;

        return $this->attachResponsibilityAndReminder($step, $tenant, 'PURCHASE_ORDER', $po->id, 'grn', $actor, $responsibility);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array{0: array<string, mixed>, 1: string, 2: Collection<int, SupplierBill>}
     */
    private function buildBillStep(
        PurchaseOrder $po,
        bool $isCurrentStage,
        string $currentDocumentId,
        ?SupplierBill $focusedBill = null,
        ?User $actor = null,
        ?Tenant $tenant = null,
        array $activeApprovals = [],
        bool $forFinanceApView = false,
    ): array {
        /** @var Collection<int, SupplierBill> $allBills */
        $allBills = $po->supplierBills;

        $activeBills = $allBills->filter(
            static fn (SupplierBill $b): bool => ! in_array($b->status, self::CANCELLED_BILL_STATUSES, true)
        )->values();

        $payableBills = $activeBills->filter(
            static fn (SupplierBill $b): bool => in_array($b->status, self::PAYABLE_BILL_STATUSES, true)
        )->values();

        $inProgressBills = $activeBills->filter(
            static fn (SupplierBill $b): bool => in_array($b->status, self::IN_PROGRESS_BILL_STATUSES, true)
        )->values();

        $poTotal = (float) $po->total_amount;
        $payableTotal = (float) $payableBills->sum('total_amount');
        $poFullyReceived = in_array($po->status, ['FULLY_RECEIVED', 'RECEIVED', 'CLOSED'], true);

        if ($activeBills->isEmpty()) {
            $status = 'pending';
            $statusLabel = 'No Bill Yet';
        } elseif ($inProgressBills->isNotEmpty()) {
            $status = 'active';
            $latestInProgress = $inProgressBills->last();
            $statusLabel = $latestInProgress instanceof SupplierBill
                ? $this->humanizeStatus($latestInProgress->status)
                : 'In Review';
        } elseif ($payableBills->isNotEmpty() && (! $poFullyReceived || ($payableTotal + 0.01) < $poTotal)) {
            $status = 'partial';
            $statusLabel = 'Partially Billed';
        } elseif ($payableBills->isNotEmpty()) {
            $status = 'completed';
            $statusLabel = 'Approved';
        } else {
            $status = 'pending';
            $statusLabel = 'No Bill Yet';
        }

        $latestBill = $activeBills->last() ?? $focusedBill;
        $canCreateBill = in_array($po->status, ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'RECEIVED'], true);

        $metricText = match ($status) {
            'completed' => sprintf('%d %s · %s', $payableBills->count(), $payableBills->count() === 1 ? 'bill' : 'bills', $this->formatIdr($payableTotal)),
            'partial' => sprintf('%s of %s billed', $this->formatIdr($payableTotal), $this->formatIdr($poTotal)),
            'active' => sprintf('%d %s in progress · %s', $activeBills->count(), $activeBills->count() === 1 ? 'bill' : 'bills', $this->formatIdr((float) $activeBills->sum('total_amount'))),
            default => 'Awaiting supplier invoice',
        };

        $explainer = match ($status) {
            'completed' => sprintf('Supplier billing is complete and approved for %s.', $this->formatIdr($payableTotal)),
            'partial' => sprintf('Approved bills total %s out of %s PO value. Record remaining supplier bill(s) as deliveries complete.', $this->formatIdr($payableTotal), $this->formatIdr($poTotal)),
            'active' => sprintf('%d supplier %s currently in draft, 3-way verification, or approval.', $inProgressBills->count(), $inProgressBills->count() === 1 ? 'bill is' : 'bills are'),
            default => $canCreateBill
                ? 'Create a Supplier Bill once the vendor invoice arrives to start 3-way matching.'
                : 'Supplier billing becomes available once the Purchase Order is approved.',
        };

        $visibleBills = $activeBills;
        if ($focusedBill instanceof SupplierBill && in_array($focusedBill->status, self::CANCELLED_BILL_STATUSES, true)) {
            $visibleBills = $visibleBills->push($focusedBill)->unique('id')->values();
        }

        $canOfferBillCreate = $this->canOfferAction($actor, ['purchasing.create_po'], true);
        $nextAction = ($canCreateBill && $canOfferBillCreate && in_array($status, ['pending', 'partial'], true))
            ? [
                'label' => $status === 'partial' ? 'Add Supplier Bill' : 'Create Bill',
                'href' => '/purchasing/bills/create?po_id='.$po->id,
            ]
            : null;

        $step = [
            'key' => 'bill',
            'icon_key' => 'receipt',
            'label' => 'Supplier Bill',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => ($latestBill?->approved_at ?? $latestBill?->verified_at ?? $latestBill?->submitted_at ?? $latestBill?->created_at)?->toIso8601String(),
            'actor_name' => $latestBill?->approver?->full_name ?? $latestBill?->verifier?->full_name ?? $latestBill?->creator?->full_name,
            'actor_avatar_data_url' => ($latestBill?->approver ?? $latestBill?->verifier ?? $latestBill?->creator)?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => $visibleBills->map(fn (SupplierBill $b): array => [
                'id' => $b->id,
                'number' => $b->bill_number,
                'status' => $b->status,
                'href' => ($forFinanceApView ? '/finance/ap/' : '/purchasing/bills/').$b->id,
                'is_current' => $currentDocumentId === $b->id,
                'meta' => $this->humanizeStatus($b->status),
            ])->values()->all(),
            'next_action' => $nextAction,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $canonicalBill = $this->stageResponsibilityResolver->pickCanonicalBill($inProgressBills, $focusedBill);
            $resolvedBill = $this->stageResponsibilityResolver->resolveBillStage(
                tenant: $tenant,
                po: $po,
                actionableBill: $canonicalBill,
                billStageStatus: $status,
                viewer: $actor,
                activeApprovals: $activeApprovals,
            );
            $step = $this->attachResponsibilityAndReminder(
                step: $step,
                tenant: $tenant,
                documentType: $resolvedBill['document_type'] ?? 'PURCHASE_ORDER',
                documentId: $resolvedBill['document_id'] ?? $po->id,
                stageKey: 'bill',
                viewer: $actor,
                responsibility: $resolvedBill['responsibility'] ?? null,
            );
        }

        return [$step, $status, $payableBills];
    }

    /**
     * @param  Collection<int, SupplierBill>  $payableBills
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    private function buildPaymentStep(
        PurchaseOrder $po,
        string $billStageStatus,
        Collection $payableBills,
        string $currentDocumentId,
        ?User $actor = null,
        ?SupplierBill $focusedBill = null,
        ?Tenant $tenant = null,
        array $activeApprovals = [],
        bool $forFinanceApView = false,
        bool $isCurrentStage = false,
    ): array {
        $payableTotal = (float) $payableBills->sum('total_amount');
        $paidTotal = (float) $payableBills->sum('paid_amount');
        $remainingBalance = max(0.0, round($payableTotal - $paidTotal, 2));

        if ($payableBills->isNotEmpty() && ($paidTotal + 0.01) >= $payableTotal && $billStageStatus === 'completed') {
            $status = 'completed';
            $statusLabel = 'Paid';
        } elseif ($paidTotal > 0.0) {
            $status = 'partial';
            $statusLabel = 'Partially Paid';
        } else {
            $status = 'pending';
            $statusLabel = $payableBills->isNotEmpty() ? 'Ready to Pay' : 'Unpaid';
        }

        $latestPaidBill = $payableBills
            ->filter(static fn (SupplierBill $b): bool => $b->paid_at !== null)
            ->sortBy('paid_at')
            ->last();

        $metricText = match ($status) {
            'completed' => sprintf('%s settled', $this->formatIdr($paidTotal)),
            'partial' => sprintf('%s / %s paid', $this->formatIdr($paidTotal), $this->formatIdr($payableTotal)),
            default => $payableBills->isNotEmpty()
                ? sprintf('%s awaiting settlement', $this->formatIdr($payableTotal))
                : 'No payable balance yet',
        };

        $explainer = match ($status) {
            'completed' => sprintf('All approved bills for %s have been settled in full (%s).', $po->po_number, $this->formatIdr($paidTotal)),
            'partial' => $remainingBalance > 0.01
                ? sprintf('%s paid so far with %s remaining on approved bills.', $this->formatIdr($paidTotal), $this->formatIdr($remainingBalance))
                : sprintf('%s paid on approved bills so far; waiting for remaining PO billing to complete.', $this->formatIdr($paidTotal)),
            default => $payableBills->isNotEmpty()
                ? sprintf('%s is approved for Accounts Payable settlement.', $this->formatIdr($payableTotal))
                : 'Payment settlement unlocks after a Supplier Bill is verified and approved.',
        };

        $canOpenAp = $this->canOfferAction($actor, ['purchasing.verify_3way', 'purchasing.pay_bill', 'finance.view', 'finance.pay_disbursement']);
        $nextAction = (! $forFinanceApView && $payableBills->isNotEmpty() && $remainingBalance > 0.01 && $canOpenAp)
            ? [
                'label' => 'Open AP Settlement',
                'href' => '/finance/ap',
            ]
            : null;

        $step = [
            'key' => 'payment',
            'icon_key' => 'wallet',
            'label' => 'Payment Settlement',
            'status' => $status,
            'status_label' => $statusLabel,
            'timestamp' => $latestPaidBill?->paid_at?->toIso8601String(),
            'actor_name' => $latestPaidBill?->payer?->full_name,
            'actor_avatar_data_url' => $latestPaidBill?->payer?->avatar_data_url,
            'metric_text' => $metricText,
            'explainer_text' => $explainer,
            'is_current_stage' => $isCurrentStage,
            'documents' => [],
            'next_action' => $nextAction,
        ];

        if ($tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
            $unpaidBills = $payableBills->filter(
                static fn (SupplierBill $b): bool => ((float) $b->total_amount - (float) $b->paid_amount) > 0.01,
            )->values();
            $canonicalPayable = $this->stageResponsibilityResolver->pickCanonicalBill($unpaidBills, $focusedBill);
            $resolvedPayment = $this->stageResponsibilityResolver->resolvePaymentStage(
                tenant: $tenant,
                payableBill: $canonicalPayable,
                viewer: $actor,
                activeApprovals: $activeApprovals,
            );
            $step = $this->attachResponsibilityAndReminder(
                step: $step,
                tenant: $tenant,
                documentType: $resolvedPayment['document_type'] ?? 'SUPPLIER_BILL',
                documentId: $resolvedPayment['document_id'] ?? ($canonicalPayable?->id ?? $po->id),
                stageKey: 'payment',
                viewer: $actor,
                responsibility: $resolvedPayment['responsibility'] ?? null,
            );
        }

        return $step;
    }

    /** @return array<string, mixed> */
    private function buildStandaloneBillTrace(SupplierBill $bill, ?User $actor = null, bool $forFinanceApView = false): array
    {
        $bill->loadMissing(['creator:id,full_name,avatar_data_url', 'verifier:id,full_name,avatar_data_url', 'approver:id,full_name,avatar_data_url', 'payer:id,full_name,avatar_data_url']);

        $billStatus = match (true) {
            in_array($bill->status, self::PAYABLE_BILL_STATUSES, true) => 'completed',
            in_array($bill->status, self::CANCELLED_BILL_STATUSES, true) => 'cancelled',
            default => 'active',
        };
        $isPaymentCurrent = $forFinanceApView && in_array($bill->status, self::PAYABLE_BILL_STATUSES, true);

        $totalAmount = (float) $bill->total_amount;
        $paidAmount = (float) $bill->paid_amount;
        $remaining = max(0.0, round($totalAmount - $paidAmount, 2));

        $billStep = [
            'key' => 'bill',
            'icon_key' => 'receipt',
            'label' => 'Supplier Bill',
            'status' => $billStatus,
            'status_label' => $this->humanizeStatus($bill->status),
            'timestamp' => ($bill->approved_at ?? $bill->verified_at ?? $bill->submitted_at ?? $bill->created_at)?->toIso8601String(),
            'actor_name' => $bill->approver?->full_name ?? $bill->verifier?->full_name ?? $bill->creator?->full_name,
            'actor_avatar_data_url' => ($bill->approver ?? $bill->verifier ?? $bill->creator)?->avatar_data_url,
            'metric_text' => $this->formatIdr($totalAmount),
            'explainer_text' => match ($billStatus) {
                'completed' => sprintf('%s is approved and ready for payment settlement.', $bill->bill_number),
                'cancelled' => sprintf('%s was %s.', $bill->bill_number, strtolower($this->humanizeStatus($bill->status))),
                default => sprintf('%s is currently %s.', $bill->bill_number, strtolower($this->humanizeStatus($bill->status))),
            },
            'is_current_stage' => ! $isPaymentCurrent,
            'documents' => [
                [
                    'id' => $bill->id,
                    'number' => $bill->bill_number,
                    'status' => $bill->status,
                    'href' => ($forFinanceApView ? '/finance/ap/' : '/purchasing/bills/').$bill->id,
                    'is_current' => true,
                    'meta' => $this->formatShortDate($bill->created_at),
                ],
            ],
            'next_action' => null,
        ];

        $isPayable = in_array($bill->status, self::PAYABLE_BILL_STATUSES, true);
        if ($isPayable && ($paidAmount + 0.01) >= $totalAmount && $totalAmount > 0) {
            $paymentStatus = 'completed';
            $paymentStatusLabel = 'Paid';
        } elseif ($isPayable && $paidAmount > 0.0) {
            $paymentStatus = 'partial';
            $paymentStatusLabel = 'Partially Paid';
        } else {
            $paymentStatus = 'pending';
            $paymentStatusLabel = $isPayable ? 'Ready to Pay' : 'Unpaid';
        }

        $paymentStep = [
            'key' => 'payment',
            'icon_key' => 'wallet',
            'label' => 'Payment Settlement',
            'status' => $paymentStatus,
            'status_label' => $paymentStatusLabel,
            'timestamp' => $bill->paid_at?->toIso8601String(),
            'actor_name' => $bill->payer?->full_name,
            'actor_avatar_data_url' => $bill->payer?->avatar_data_url,
            'metric_text' => match ($paymentStatus) {
                'completed' => sprintf('%s settled', $this->formatIdr($paidAmount)),
                'partial' => sprintf('%s / %s paid', $this->formatIdr($paidAmount), $this->formatIdr($totalAmount)),
                default => $isPayable ? sprintf('%s due', $this->formatIdr($totalAmount)) : 'Awaiting approval',
            },
            'explainer_text' => match ($paymentStatus) {
                'completed' => sprintf('%s has been settled in full.', $bill->bill_number),
                'partial' => sprintf('%s paid with %s remaining.', $this->formatIdr($paidAmount), $this->formatIdr($remaining)),
                default => $isPayable
                    ? 'Bill is approved for Accounts Payable settlement.'
                    : 'Payment unlocks once the Supplier Bill is approved.',
            },
            'is_current_stage' => $isPaymentCurrent,
            'documents' => [],
            'next_action' => (! $forFinanceApView && $isPayable && $remaining > 0.01 && $this->canOfferAction($actor, ['purchasing.verify_3way', 'purchasing.pay_bill', 'finance.view', 'finance.pay_disbursement']))
                ? [
                    'label' => 'Open AP Settlement',
                    'href' => '/finance/ap',
                ]
                : null,
        ];

        $steps = [$billStep, $paymentStep];

        if ($bill->exists && $this->stageResponsibilityResolver !== null) {
            $tenant = $this->resolveTenantModel($bill->tenant_id);
            if ($tenant instanceof Tenant) {
                $activeApprovals = $this->stageResponsibilityResolver->loadActiveApprovals($tenant->id, [$bill->id]);

                $resolvedBill = $this->stageResponsibilityResolver->resolveBillStage(
                    tenant: $tenant,
                    po: null,
                    actionableBill: $bill,
                    billStageStatus: $billStatus,
                    viewer: $actor,
                    activeApprovals: $activeApprovals,
                );
                $steps[0] = $this->attachResponsibilityAndReminder(
                    step: $steps[0],
                    tenant: $tenant,
                    documentType: $resolvedBill['document_type'] ?? 'SUPPLIER_BILL',
                    documentId: $resolvedBill['document_id'] ?? $bill->id,
                    stageKey: 'bill',
                    viewer: $actor,
                    responsibility: $resolvedBill['responsibility'] ?? null,
                );

                $resolvedPayment = ($isPayable && $remaining > 0.01)
                    ? $this->stageResponsibilityResolver->resolvePaymentStage(
                        tenant: $tenant,
                        payableBill: $bill,
                        viewer: $actor,
                        activeApprovals: $activeApprovals,
                    )
                    : null;
                $steps[1] = $this->attachResponsibilityAndReminder(
                    step: $steps[1],
                    tenant: $tenant,
                    documentType: $resolvedPayment['document_type'] ?? 'SUPPLIER_BILL',
                    documentId: $resolvedPayment['document_id'] ?? $bill->id,
                    stageKey: 'payment',
                    viewer: $actor,
                    responsibility: $resolvedPayment['responsibility'] ?? null,
                );
            }
        }

        return [
            'flow_key' => 'purchasing_p2p',
            'flow_variant' => 'standalone',
            'current_stage_key' => $isPaymentCurrent ? 'payment' : 'bill',
            'current_document_id' => $bill->id,
            'progress_percent' => $this->computeProgressPercent($steps),
            'summary_text' => 'Direct supplier bill without a linked Purchase Order.',
            'sla' => $this->resolveDocumentSla(
                $bill->tenant_id,
                ['SUPPLIER_BILL', 'SUPPLIER_BILL_VERIFY', 'AP_SETTLEMENT'],
                $bill->id,
                $tenant?->default_timezone,
            ),
            'steps' => $steps,
        ];
    }
}
