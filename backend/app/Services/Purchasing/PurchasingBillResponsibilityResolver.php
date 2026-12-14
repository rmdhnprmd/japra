<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\ApprovalItem;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;

/**
 * Resolves supplier-bill verification, approval, and AP payment settlement responsibility.
 */
final class PurchasingBillResponsibilityResolver
{
    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly ApSodRoutingService $apSodRouting,
    ) {}

    /**
     * Resolves responsibility for an actionable Supplier Bill before payment settlement.
     *
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveForSpecificBill(
        Tenant $tenant,
        SupplierBill $bill,
        ?User $viewer,
        array $activeApprovals = [],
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
}
