<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\BranchTransfer;
use App\Models\StockAdjustment;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;

/**
 * Single source of truth for Inventory document stage-to-responsibility mapping.
 * Shared across Branch Transfers and Stock Opnames for Document Trace and Reminders.
 */
final class InventoryStageResponsibilityResolver
{
    /** @var list<string> */
    private const INVENTORY_APPROVAL_SUBJECT_TYPES = [
        'BRANCH_TRANSFER',
        'STOCK_OPNAME',
        'STOCK_ADJUSTMENT',
    ];

    /** @var list<string> */
    private const ACTIVE_APPROVAL_STATUSES = [
        'PENDING',
        'PENDING_APPROVAL',
        'IN_REVIEW',
        'ESCALATED',
        'REQUEST_CHANGES',
    ];

    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly ?ActiveApprovalLoader $activeApprovalLoader = null,
    ) {}

    /**
     * Eagerly loads active/escalated ApprovalItems for Inventory documents.
     *
     * @param  list<string|null>  $subjectIds
     * @return array<string, ApprovalItem> Keyed by "{SUBJECT_TYPE}:{subject_id}"
     */
    public function loadActiveApprovals(string $tenantId, array $subjectIds): array
    {
        $loader = $this->activeApprovalLoader ?? new ActiveApprovalLoader;

        return $loader->load(
            tenantId: $tenantId,
            subjectTypes: self::INVENTORY_APPROVAL_SUBJECT_TYPES,
            subjectIds: $subjectIds,
            statuses: self::ACTIVE_APPROVAL_STATUSES,
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveBranchTransferApprovalStage(
        Tenant $tenant,
        BranchTransfer $transfer,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        $approval = $activeApprovals['BRANCH_TRANSFER:'.$transfer->id] ?? null;

        if ($transfer->status !== 'PENDING_APPROVAL' && ! $approval instanceof ApprovalItem) {
            return null;
        }

        $tier = max(1, (int) ($approval?->tier_level ?? 1));
        $excludedUserIds = array_values(array_filter([
            $approval?->maker_user_id ?? $transfer->created_by,
        ]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $transfer->origin_branch_id,
            actionLabel: 'Approve Branch Transfer',
            approvalTier: $tier,
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }

    public function resolveBranchTransferDispatchStage(
        Tenant $tenant,
        BranchTransfer $transfer,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($transfer->status !== 'DRAFT') {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $transfer->origin_branch_id,
            actionLabel: 'Dispatch Transfer',
            requiredPermissions: ['inventory.branch_transfer', 'inventory.dispatch_outbound'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse Staff', 'Branch Manager'],
        );
    }

    public function resolveBranchTransferReceiveStage(
        Tenant $tenant,
        BranchTransfer $transfer,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($transfer->status !== 'IN_TRANSIT') {
            return null;
        }

        // Mirrors ReceiveBranchTransferAction Anti-Self-Receive (SOD_SELF_APPROVAL) guard.
        $excludedUserIds = array_values(array_filter([
            $transfer->dispatched_by,
        ]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $transfer->destination_branch_id,
            actionLabel: 'Receive Transfer',
            requiredPermissions: ['inventory.branch_transfer', 'inventory.receive_stock'],
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse Staff', 'Branch Manager'],
        );
    }

    public function resolveStockOpnameCountStage(
        Tenant $tenant,
        StockOpname $opname,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($opname->status !== 'IN_PROGRESS') {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $opname->branch_id,
            actionLabel: 'Complete & Submit Stock Opname',
            requiredPermissions: ['inventory.stock_opname'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse Staff', 'Branch Manager'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveStockOpnameApprovalStage(
        Tenant $tenant,
        StockOpname $opname,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        $approval = $activeApprovals['STOCK_OPNAME:'.$opname->id] ?? null;

        if ($opname->status !== 'PENDING_APPROVAL' && ! $approval instanceof ApprovalItem) {
            return null;
        }

        $tier = max(1, (int) ($approval?->tier_level ?? 1));
        $excludedUserIds = array_values(array_filter([
            $approval?->maker_user_id ?? $opname->created_by,
        ]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $opname->branch_id,
            actionLabel: 'Approve Stock Opname',
            approvalTier: $tier,
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }

    public function resolveStockAdjustmentDraftStage(
        Tenant $tenant,
        StockAdjustment $adjustment,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($adjustment->status !== 'DRAFT') {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $adjustment->branch_id,
            actionLabel: 'Submit Stock Adjustment',
            requiredPermissions: ['inventory.stock_opname'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse Staff', 'Branch Manager'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveStockAdjustmentApprovalStage(
        Tenant $tenant,
        StockAdjustment $adjustment,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        $approval = $activeApprovals['STOCK_ADJUSTMENT:'.$adjustment->id] ?? null;

        if ($adjustment->status !== 'PENDING_APPROVAL' && ! $approval instanceof ApprovalItem) {
            return null;
        }

        $tier = max(1, (int) ($approval?->tier_level ?? 1));
        $excludedUserIds = array_values(array_filter([
            $approval?->maker_user_id ?? $adjustment->created_by,
        ]));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $adjustment->branch_id,
            actionLabel: 'Approve Stock Adjustment',
            approvalTier: $tier,
            excludedUserIds: $excludedUserIds,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }
}
