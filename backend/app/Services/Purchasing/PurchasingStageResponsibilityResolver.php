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
    private readonly PurchasingBillResponsibilityResolver $billResponsibilityResolver;

    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        ApSodRoutingService $apSodRouting,
        private readonly ?ActiveApprovalLoader $activeApprovalLoader = null,
        ?PurchasingBillResponsibilityResolver $billResponsibilityResolver = null,
    ) {
        $this->billResponsibilityResolver = $billResponsibilityResolver
            ?? new PurchasingBillResponsibilityResolver($responsibilityResolver, $apSodRouting);
    }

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
            $responsibility = $this->billResponsibilityResolver->resolveForSpecificBill($tenant, $actionableBill, $viewer, $activeApprovals);
            if ($responsibility === null) {
                return null;
            }

            $actionUrl = $actionableBill->status === 'DRAFT'
                ? '/purchasing/bills/'.$actionableBill->id
                : '/finance/ap/'.$actionableBill->id;

            return [
                'responsibility' => $responsibility,
                'document_type' => 'SUPPLIER_BILL',
                'document_id' => $actionableBill->id,
                'document_number' => $actionableBill->bill_number,
                'action_url' => $actionUrl,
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
        return $this->billResponsibilityResolver->resolvePaymentStage($tenant, $payableBill, $viewer, $activeApprovals);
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
}
