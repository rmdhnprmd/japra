<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;

/**
 * Resolves Credit Note approval, physical return receipt, and reversal posting responsibilities.
 */
final class SalesCreditNoteStageResponsibilityResolver
{
    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly BranchRoleDirectoryService $roleDirectory,
    ) {}

    public function needsPhysicalReceipt(CreditNote $cn): bool
    {
        $cn->loadMissing('lines:id,credit_note_id,return_condition');

        return $cn->lines->contains(
            static fn ($line): bool => in_array((string) $line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true),
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveApprovalStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        if ($cn->status !== 'PENDING_APPROVAL') {
            return null;
        }

        $approval = $activeApprovals['CREDIT_NOTE:'.$cn->id] ?? null;
        $tier = max(1, (int) ($approval?->tier_level ?? 1));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $cn->branch_id,
            actionLabel: sprintf('Tier %d Credit Note Approval', $tier),
            approvalTier: $tier,
            excludedUserIds: array_values(array_filter([$cn->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }

    public function resolveReturnReceiptStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($cn->status !== 'APPROVED' || ! $this->needsPhysicalReceipt($cn) || $cn->return_received_at !== null) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $cn->branch_id,
            actionLabel: 'Receive Returned Goods',
            requiredPermissions: ['inventory.receive_stock'],
            excludedUserIds: array_values(array_filter([$cn->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse'],
        );
    }

    public function resolvePostingStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($cn->status !== 'APPROVED') {
            return null;
        }

        if ($this->needsPhysicalReceipt($cn) && $cn->return_received_at === null) {
            return null;
        }

        $hasActiveAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $cn->branch_id);
        $requiredPermissions = $hasActiveAccountant
            ? ['sales.verify_ar', 'finance.journal_create']
            : ['sales.verify_ar', 'finance.journal_create', 'approvals.approve_level1'];

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $cn->branch_id,
            actionLabel: 'Post Credit Note Reversal',
            requiredPermissions: $requiredPermissions,
            excludedUserIds: array_values(array_filter([$cn->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Accountant', 'Finance'],
        );
    }
}
