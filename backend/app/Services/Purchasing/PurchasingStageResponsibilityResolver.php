<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApprovalItem;
use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;
use Illuminate\Support\Collection;

/**
 * Single source of truth for Purchasing P2P stage-to-responsibility mapping.
 * Mirrors runtime ApSodRoutingService, RecordGrnAction, VerifyThreeWayMatchAction,
 * PayApAction, and SodRuleEngine rules.
 */
final class PurchasingStageResponsibilityResolver
{
    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly ApSodRoutingService $apSodRouting,
        private readonly ?ActiveApprovalLoader $activeApprovalLoader = null,
    ) {}

    /**
     * Eagerly loads active ApprovalItems for a PO and its supplier bills in one query.
     *
     * @param  list<string>  $subjectIds
     * @return array<string, ApprovalItem> Keyed by "{subject_type}:{subject_id}"
     */
    public function loadActiveApprovals(string $tenantId, array $subjectIds): array
    {
        $loader = $this->activeApprovalLoader ?? new ActiveApprovalLoader;

        return $loader->load(
            tenantId: $tenantId,
            subjectTypes: ['PO', 'SUPPLIER_BILL_VERIFY', 'SUPPLIER_BILL', 'AP_SETTLEMENT'],
            subjectIds: $subjectIds,
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolvePoStage(
        Tenant $tenant,
        PurchaseOrder $po,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        if ($po->status === 'DRAFT') {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $po->branch_id,
                actionLabel: 'Submit Purchase Order',
                requiredPermissions: ['purchasing.create_po'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Purchasing'],
            );
        }

        if ($po->status === 'PENDING_APPROVAL') {
            $approval = $activeApprovals['PO:'.$po->id] ?? null;
            $tier = max(1, (int) ($approval?->tier_level ?? 1));

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $po->branch_id,
                actionLabel: sprintf('Tier %d PO Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_filter([$po->created_by]),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
            );
        }

        return null;
    }

    public function resolveGrnStage(
        Tenant $tenant,
        PurchaseOrder $po,
        string $grnStageStatus,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        $receivable = in_array($po->status, ['APPROVED', 'PARTIALLY_RECEIVED'], true);
        if (! $receivable || ! in_array($grnStageStatus, ['pending', 'partial', 'warning'], true)) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $po->branch_id,
            actionLabel: 'Record Goods Receipt',
            requiredPermissions: ['purchasing.receive_grn', 'inventory.receive_stock'],
            excludedUserIds: array_filter([$po->created_by]),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse'],
        );
    }

    /**
     * Resolves responsibility and canonical target metadata for the Supplier Bill stage.
     *
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return ?array{
     *   responsibility: DocumentResponsibilityResult,
     *   document_type: string,
     *   document_id: string,
     *   document_number: string,
     *   action_url: string
     * }
     */
    public function resolveBillStage(
        Tenant $tenant,
        ?PurchaseOrder $po,
        ?SupplierBill $actionableBill,
        string $billStageStatus,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?array {
        if ($actionableBill instanceof SupplierBill) {
            $responsibility = $this->resolveForSpecificBill($tenant, $actionableBill, $viewer, $activeApprovals);
            if ($responsibility === null) {
                return null;
            }

            return [
                'responsibility' => $responsibility,
                'document_type' => 'SUPPLIER_BILL',
                'document_id' => $actionableBill->id,
                'document_number' => $actionableBill->bill_number,
                'action_url' => '/purchasing/bills/'.$actionableBill->id,
            ];
        }

        if (
            $po instanceof PurchaseOrder
            && in_array($po->status, ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'RECEIVED'], true)
            && in_array($billStageStatus, ['pending', 'partial'], true)
        ) {
            $responsibility = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $po->branch_id,
                actionLabel: 'Create Supplier Bill',
                requiredPermissions: ['purchasing.create_po'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Purchasing'],
            );

            return [
                'responsibility' => $responsibility,
                'document_type' => 'PURCHASE_ORDER',
                'document_id' => $po->id,
                'document_number' => $po->po_number,
                'action_url' => '/purchasing/orders/'.$po->id,
            ];
        }

        return null;
    }

    /**
     * Resolves responsibility and canonical target metadata for the Payment Settlement stage.
     *
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return ?array{
     *   responsibility: DocumentResponsibilityResult,
     *   document_type: string,
     *   document_id: string,
     *   document_number: string,
     *   action_url: string
     * }
     */
    public function resolvePaymentStage(
        Tenant $tenant,
        ?SupplierBill $payableBill,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?array {
        if (! $payableBill instanceof SupplierBill) {
            return null;
        }

        $remaining = max(0.0, round((float) $payableBill->total_amount - (float) $payableBill->paid_amount, 2));
        if ($remaining <= 0.01) {
            return null;
        }

        $escalation = $activeApprovals['AP_SETTLEMENT:'.$payableBill->id] ?? null;
        if ($escalation instanceof ApprovalItem) {
            $tier = max(2, (int) $escalation->tier_level);
            $responsibility = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $payableBill->branch_id,
                actionLabel: 'AP Payment Settlement',
                approvalTier: $tier,
                excludedUserIds: array_filter([$payableBill->created_by]),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Tenant Admin'],
            );
        } else {
            $pathInfo = $this->apSodRouting->resolvePath($tenant->id, $payableBill);
            $pathCode = $pathInfo['path_code'];

            if ($pathCode === 'PATH_4_SOLO_BM') {
                $responsibility = $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $payableBill->branch_id,
                    actionLabel: 'AP Payment Settlement',
                    approvalTier: 2,
                    excludedUserIds: array_filter([$payableBill->created_by]),
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Tenant Admin'],
                );
            } else {
                // PATH_1_STANDARD / under-limit PATH_2 / PATH_3:
                // Never exclude $bill->verified_by on PATH_1_STANDARD (single-accountant branch verifier pays the bill).
                $responsibility = $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $payableBill->branch_id,
                    actionLabel: 'AP Payment Settlement',
                    requiredPermissions: ['purchasing.pay_bill', 'finance.pay_disbursement'],
                    excludedUserIds: array_filter([$payableBill->created_by]),
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Accountant'],
                );
            }
        }

        return [
            'responsibility' => $responsibility,
            'document_type' => 'SUPPLIER_BILL',
            'document_id' => $payableBill->id,
            'document_number' => $payableBill->bill_number,
            'action_url' => '/finance/ap/'.$payableBill->id,
        ];
    }

    /**
     * Deterministically selects the canonical actionable bill for multi-bill POs:
     * prefers $focusedBill if actionable, otherwise selects the oldest actionable bill.
     *
     * @param  Collection<int, SupplierBill>  $candidates
     */
    public function pickCanonicalBill(Collection $candidates, ?SupplierBill $focusedBill = null): ?SupplierBill
    {
        if ($candidates->isEmpty()) {
            return null;
        }

        if ($focusedBill instanceof SupplierBill) {
            $match = $candidates->first(static fn (SupplierBill $b): bool => $b->id === $focusedBill->id);
            if ($match instanceof SupplierBill) {
                return $match;
            }
        }

        return $candidates->sortBy('created_at')->first();
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    private function resolveForSpecificBill(
        Tenant $tenant,
        SupplierBill $bill,
        ?User $viewer,
        array $activeApprovals,
    ): ?DocumentResponsibilityResult {
        if ($bill->status === 'DRAFT') {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $bill->branch_id,
                actionLabel: 'Submit Supplier Bill',
                requiredPermissions: ['purchasing.create_po'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Purchasing'],
            );
        }

        if (in_array($bill->status, ['SUBMITTED', 'PENDING_VERIFICATION'], true)) {
            $escalation = $activeApprovals['SUPPLIER_BILL_VERIFY:'.$bill->id] ?? null;
            if ($escalation instanceof ApprovalItem) {
                $tier = max(2, (int) $escalation->tier_level);

                return $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $bill->branch_id,
                    actionLabel: '3-Way Verification',
                    approvalTier: $tier,
                    excludedUserIds: array_filter([$bill->created_by]),
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Tenant Admin'],
                );
            }

            $pathInfo = $this->apSodRouting->resolvePath($tenant->id, $bill);
            $pathCode = $pathInfo['path_code'];

            if ($pathCode === 'PATH_4_SOLO_BM') {
                return $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $bill->branch_id,
                    actionLabel: '3-Way Verification',
                    approvalTier: 2,
                    excludedUserIds: array_filter([$bill->created_by]),
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Tenant Admin'],
                );
            }

            if (in_array($pathCode, ['PATH_2_MANUAL_ACCOUNTANT', 'PATH_3_NO_ACCOUNTANT'], true)) {
                return $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $bill->branch_id,
                    actionLabel: '3-Way Verification',
                    excludedUserIds: array_filter([$bill->created_by]),
                    viewer: $viewer,
                    isMutation: true,
                    requiredRoleCodes: ['BRANCH_MANAGER'],
                    fallbackRoleLabels: ['Branch Manager'],
                );
            }

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $bill->branch_id,
                actionLabel: '3-Way Verification',
                requiredPermissions: ['purchasing.verify_3way'],
                excludedUserIds: array_filter([$bill->created_by]),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Accountant'],
            );
        }

        if (in_array($bill->status, ['VERIFIED', 'PENDING_APPROVAL'], true)) {
            $approval = $activeApprovals['SUPPLIER_BILL:'.$bill->id] ?? null;
            $tier = max(1, (int) ($approval?->tier_level ?? 1));

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $bill->branch_id,
                actionLabel: sprintf('Tier %d Bill Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_filter([$bill->created_by, $bill->verified_by]),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
            );
        }

        return null;
    }
}
