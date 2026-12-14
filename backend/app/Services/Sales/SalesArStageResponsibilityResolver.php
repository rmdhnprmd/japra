<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;

/**
 * Resolves AR Settlement verification responsibility mirroring VerifyArAction RBAC, limit, and SoD guards.
 */
final class SalesArStageResponsibilityResolver
{
    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return ?array{
     *   responsibility: DocumentResponsibilityResult,
     *   document_type: string,
     *   document_id: string,
     *   document_number: string,
     *   action_url: string
     * }
     */
    public function resolve(
        Tenant $tenant,
        ?SalesInvoice $invoice,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?array {
        if (! $invoice instanceof SalesInvoice || ! in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
            return null;
        }

        $openBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 2));
        if ($openBalance <= 0.01) {
            return null;
        }

        $escalation = $activeApprovals['AR_VERIFICATION:'.$invoice->id] ?? null;
        if ($escalation instanceof ApprovalItem) {
            $responsibility = $this->resolveEscalatedTierTwo($tenant, $invoice, $viewer, max(2, (int) $escalation->tier_level));
        } else {
            $responsibility = $this->resolveStandardOrFallback($tenant, $invoice, $viewer, $openBalance);
        }

        return [
            'responsibility' => $responsibility,
            'document_type' => 'SALES_INVOICE',
            'document_id' => $invoice->id,
            'document_number' => $invoice->invoice_number,
            'action_url' => '/sales/invoices/'.$invoice->id,
        ];
    }

    private function resolveStandardOrFallback(
        Tenant $tenant,
        SalesInvoice $invoice,
        ?User $viewer,
        float $openBalance,
    ): DocumentResponsibilityResult {
        $invoice->loadMissing('salesOrder:id,approved_by');
        $isStrict = strtoupper((string) $tenant->sod_profile) === 'STRICT';
        $parentSoApprover = $invoice->salesOrder?->approved_by;

        $excluded = array_values(array_filter([$invoice->created_by]));
        if ($isStrict && $parentSoApprover !== null && $parentSoApprover !== '') {
            $excluded[] = $parentSoApprover;
            $excluded = array_values(array_unique($excluded));
        }

        $hasActiveAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $invoice->branch_id);
        $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SALES_INVOICE');
        $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
        $exceedsBmLimit = $openBalance > $managerLimit;

        if ($hasActiveAccountant && ($isStrict || $exceedsBmLimit)) {
            // Case 1 (Strict + Accountant) & Case 2 (Accountant + > BM limit in any profile): Accountant only
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $invoice->branch_id,
                actionLabel: 'Verify AR Settlement',
                requiredPermissions: ['sales.verify_ar'],
                excludedUserIds: $excluded,
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Accountant'],
            );
        }

        if (! $hasActiveAccountant && $exceedsBmLimit) {
            // Case 3a (No Accountant + > BM limit): escalate directly to Tier 2 Tenant Admin
            return $this->resolveEscalatedTierTwo($tenant, $invoice, $viewer);
        }

        // Case 3b / Case 4: Branch-level Accountant or Branch Manager
        $branchResponsibility = $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $invoice->branch_id,
            actionLabel: 'Verify AR Settlement',
            requiredPermissions: ['sales.verify_ar', 'approvals.approve_level1'],
            excludedUserIds: $excluded,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Accountant', 'Branch Manager'],
        );

        // In Strict SoD without an Accountant, if the BM who approved parent SO was excluded
        // leaving 0 eligible branch-level verifiers, escalate to Tier 2 Tenant Admin.
        if (
            ! $hasActiveAccountant
            && $isStrict
            && $parentSoApprover !== null
            && $parentSoApprover !== ''
            && $branchResponsibility->eligibleUsers === []
        ) {
            return $this->resolveEscalatedTierTwo($tenant, $invoice, $viewer);
        }

        return $branchResponsibility;
    }

    private function resolveEscalatedTierTwo(
        Tenant $tenant,
        SalesInvoice $invoice,
        ?User $viewer,
        int $tier = 2,
    ): DocumentResponsibilityResult {
        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $invoice->branch_id,
            actionLabel: sprintf('Tier %d AR Verification Approval', $tier),
            approvalTier: $tier,
            excludedUserIds: array_values(array_filter([$invoice->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Tenant Admin'],
        );
    }
}
