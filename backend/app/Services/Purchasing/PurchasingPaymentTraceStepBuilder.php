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

final class PurchasingPaymentTraceStepBuilder extends AbstractDocumentTraceService
{
    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /**
     * @param  Collection<int, SupplierBill>  $payableBills
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return array<string, mixed>
     */
    public function buildPaymentStep(
        PurchaseOrder $po,
        string $billStageStatus,
        Collection $payableBills,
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
}
