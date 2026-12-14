<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApprovalItem;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;
use Illuminate\Support\Collection;

final class PurchasingBillTraceStepBuilder extends AbstractDocumentTraceService
{
    public const PAYABLE_BILL_STATUSES = ['APPROVED', 'PARTIALLY_PAID', 'PAID'];

    public const IN_PROGRESS_BILL_STATUSES = [
        'DRAFT',
        'SUBMITTED',
        'PENDING_VERIFICATION',
        'VERIFIED',
        'PENDING_APPROVAL',
    ];

    public const CANCELLED_BILL_STATUSES = ['CANCELLED', 'REJECTED'];

    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array{0: array<string, mixed>, 1: string, 2: Collection<int, SupplierBill>}
     */
    public function buildBillStep(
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

        if ($nextAction === null && $status === 'active') {
            $canonicalInProgressBill = ($focusedBill instanceof SupplierBill && $inProgressBills->contains('id', $focusedBill->id))
                ? $focusedBill
                : $inProgressBills->sortBy('created_at')->first();
            $nextAction = $this->buildBillApHandoffAction($canonicalInProgressBill, $actor, $forFinanceApView);
        }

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
     * Builds an AP handoff CTA on the Supplier Bill stage once a bill enters 3-way verification or approval.
     *
     * @return ?array{label: string, href: string}
     */
    public function buildBillApHandoffAction(?SupplierBill $bill, ?User $actor, bool $forFinanceApView): ?array
    {
        if ($forFinanceApView || ! $bill instanceof SupplierBill) {
            return null;
        }

        $label = match (true) {
            in_array($bill->status, ['SUBMITTED', 'PENDING_VERIFICATION'], true) => 'Verify 3-Way Match',
            in_array($bill->status, ['VERIFIED', 'PENDING_APPROVAL'], true) => 'Review in Finance AP',
            default => null,
        };

        if ($label === null) {
            return null;
        }

        if (! $this->canOfferAction($actor, ['purchasing.verify_3way', 'finance.view', 'finance.journal_create', 'finance.reconcile_bank'])) {
            return null;
        }

        return [
            'label' => $label,
            'href' => '/finance/ap/'.$bill->id,
        ];
    }
}
