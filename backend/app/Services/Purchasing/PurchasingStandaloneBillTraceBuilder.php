<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

final class PurchasingStandaloneBillTraceBuilder extends AbstractDocumentTraceService
{
    public function __construct(
        private readonly PurchasingBillTraceStepBuilder $billStepBuilder,
        ?OperationalAccessGuard $accessGuard = null,
        private readonly ?PurchasingStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);
    }

    /** @return array<string, mixed> */
    public function build(SupplierBill $bill, ?User $actor = null, bool $forFinanceApView = false): array
    {
        $relations = ['creator:id,full_name,avatar_data_url', 'verifier:id,full_name,avatar_data_url', 'approver:id,full_name,avatar_data_url', 'payer:id,full_name,avatar_data_url'];
        if ($bill->exists) {
            $relations[] = 'branch:id,timezone';
        }
        $bill->loadMissing($relations);

        $tenant = $bill->exists ? $this->resolveTenantModel($bill->tenant_id) : null;
        $timezone = $this->resolveWorkspaceTimezone(
            $bill->relationLoaded('branch') ? $bill->branch?->timezone : null,
            $tenant?->default_timezone,
        );

        $billStatus = match (true) {
            in_array($bill->status, PurchasingBillTraceStepBuilder::PAYABLE_BILL_STATUSES, true) => 'completed',
            in_array($bill->status, PurchasingBillTraceStepBuilder::CANCELLED_BILL_STATUSES, true) => 'cancelled',
            default => 'active',
        };
        $isPaymentCurrent = $forFinanceApView && in_array($bill->status, PurchasingBillTraceStepBuilder::PAYABLE_BILL_STATUSES, true);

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
                    'meta' => $this->formatShortDate($bill->created_at, $timezone),
                ],
            ],
            'next_action' => $this->billStepBuilder->buildBillApHandoffAction($bill, $actor, $forFinanceApView),
        ];

        $isPayable = in_array($bill->status, PurchasingBillTraceStepBuilder::PAYABLE_BILL_STATUSES, true);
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

        if ($bill->exists && $tenant instanceof Tenant && $this->stageResponsibilityResolver !== null) {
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
