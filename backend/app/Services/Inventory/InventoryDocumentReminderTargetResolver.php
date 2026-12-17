<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\ApprovalItem;
use App\Models\BranchTransfer;
use App\Models\StockAdjustment;
use App\Models\StockOpname;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
use App\Services\Shared\Documents\DocumentResponsibilityResult;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Inventory module target resolver for POST /api/documents/reminders.
 * Handles BRANCH_TRANSFER and STOCK_OPNAME workflows.
 */
final class InventoryDocumentReminderTargetResolver implements DocumentReminderTargetResolverInterface
{
    /** @var list<string> */
    private const SUPPORTED_TYPES = [
        'BRANCH_TRANSFER',
        'STOCK_OPNAME',
        'STOCK_ADJUSTMENT',
    ];

    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'inventory.view',
        'inventory.branch_transfer',
        'inventory.dispatch_outbound',
        'inventory.receive_stock',
        'approvals.approve_level1',
    ];

    /** @var list<string> */
    private const OPNAME_VIEW_PERMISSIONS = [
        'inventory.view',
        'inventory.stock_opname',
        'inventory.reconcile_offline',
        'approvals.approve_level1',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly InventoryStageResponsibilityResolver $stageResolver,
    ) {}

    public function supports(string $documentType): bool
    {
        return in_array(strtoupper(trim($documentType)), self::SUPPORTED_TYPES, true);
    }

    public function resolve(
        Tenant $tenant,
        User $actor,
        string $documentType,
        string $documentId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $type = strtoupper(trim($documentType));
        $stage = strtolower(trim($stageKey));

        if (! Str::isUuid($documentId)) {
            return $this->documentNotFound('Inventory document was not found.');
        }

        if ($type === 'BRANCH_TRANSFER') {
            return $this->resolveForBranchTransfer($tenant, $actor, $documentId, $stage);
        }

        if ($type === 'STOCK_OPNAME') {
            return $this->resolveForStockOpname($tenant, $actor, $documentId, $stage);
        }

        if ($type === 'STOCK_ADJUSTMENT') {
            return $this->resolveForStockAdjustment($tenant, $actor, $documentId, $stage);
        }

        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'UNSUPPORTED_DOCUMENT_TYPE',
            'Unsupported Inventory document type for reminder.',
        );
    }

    private function resolveForBranchTransfer(
        Tenant $tenant,
        User $actor,
        string $transferId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $transfer = BranchTransfer::query()
            ->where('tenant_id', $tenant->id)
            ->find($transferId);

        if (! $transfer instanceof BranchTransfer) {
            return $this->documentNotFound('Branch transfer was not found.');
        }

        if ($authError = $this->authorizeTransferOversight($tenant, $actor, $transfer)) {
            return $authError;
        }

        if ($stageKey === 'approval') {
            $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$transfer->id]);
            $resp = $this->stageResolver->resolveBranchTransferApprovalStage($tenant, $transfer, $actor, $activeApprovals);
            if ($resp === null) {
                return $this->stageNotActionable('This branch transfer is not currently awaiting approval.');
            }

            $approval = $activeApprovals['BRANCH_TRANSFER:'.$transfer->id] ?? null;

            return $this->buildTarget(
                documentType: 'BRANCH_TRANSFER',
                documentId: $transfer->id,
                documentNumber: $transfer->transfer_number,
                stageKey: 'approval',
                branchId: $transfer->origin_branch_id,
                actionUrl: $approval instanceof ApprovalItem ? '/approvals/'.$approval->id : '/inventory/transfers/'.$transfer->id,
                responsibility: $resp,
            );
        }

        if ($stageKey === 'dispatch') {
            $resp = $this->stageResolver->resolveBranchTransferDispatchStage($tenant, $transfer, $actor);
            if ($resp === null) {
                return $this->stageNotActionable('This branch transfer is no longer awaiting origin dispatch.');
            }

            return $this->buildTarget(
                documentType: 'BRANCH_TRANSFER',
                documentId: $transfer->id,
                documentNumber: $transfer->transfer_number,
                stageKey: 'dispatch',
                branchId: $transfer->origin_branch_id,
                actionUrl: '/inventory/transfers/'.$transfer->id,
                responsibility: $resp,
            );
        }

        if ($stageKey === 'receive') {
            $resp = $this->stageResolver->resolveBranchTransferReceiveStage($tenant, $transfer, $actor);
            if ($resp === null) {
                return $this->stageNotActionable('This branch transfer is not currently in transit for destination receipt.');
            }

            return $this->buildTarget(
                documentType: 'BRANCH_TRANSFER',
                documentId: $transfer->id,
                documentNumber: $transfer->transfer_number,
                stageKey: 'receive',
                branchId: $transfer->destination_branch_id,
                actionUrl: '/inventory/transfers/'.$transfer->id,
                responsibility: $resp,
            );
        }

        return $this->invalidStageKey('Invalid stage key for Branch Transfer reminder.');
    }

    private function resolveForStockOpname(
        Tenant $tenant,
        User $actor,
        string $opnameId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $opname = StockOpname::query()
            ->where('tenant_id', $tenant->id)
            ->find($opnameId);

        if (! $opname instanceof StockOpname) {
            return $this->documentNotFound('Stock opname was not found.');
        }

        if ($authError = $this->authorizeOpnameOversight($tenant, $actor, $opname)) {
            return $authError;
        }

        if ($stageKey === 'count') {
            $resp = $this->stageResolver->resolveStockOpnameCountStage($tenant, $opname, $actor);
            if ($resp === null) {
                return $this->stageNotActionable('This stock opname is no longer in physical counting.');
            }

            return $this->buildTarget(
                documentType: 'STOCK_OPNAME',
                documentId: $opname->id,
                documentNumber: $opname->opname_number,
                stageKey: 'count',
                branchId: $opname->branch_id,
                actionUrl: '/inventory/opnames/'.$opname->id,
                responsibility: $resp,
            );
        }

        if ($stageKey === 'approval') {
            $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$opname->id]);
            $resp = $this->stageResolver->resolveStockOpnameApprovalStage($tenant, $opname, $actor, $activeApprovals);
            if ($resp === null) {
                return $this->stageNotActionable('This stock opname is not currently awaiting variance approval.');
            }

            $approval = $activeApprovals['STOCK_OPNAME:'.$opname->id] ?? null;

            return $this->buildTarget(
                documentType: 'STOCK_OPNAME',
                documentId: $opname->id,
                documentNumber: $opname->opname_number,
                stageKey: 'approval',
                branchId: $opname->branch_id,
                actionUrl: $approval instanceof ApprovalItem ? '/approvals/'.$approval->id : '/inventory/opnames/'.$opname->id,
                responsibility: $resp,
            );
        }

        return $this->invalidStageKey('Invalid stage key for Stock Opname reminder.');
    }

    private function resolveForStockAdjustment(
        Tenant $tenant,
        User $actor,
        string $adjustmentId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $adjustment = StockAdjustment::query()
            ->where('tenant_id', $tenant->id)
            ->find($adjustmentId);

        if (! $adjustment instanceof StockAdjustment) {
            return $this->documentNotFound('Stock adjustment was not found.');
        }

        $actor->loadMissing('roles');
        $requestedBranchId = $actor->isTenantAdmin() ? null : $adjustment->branch_id;

        if ($authError = $this->authorizeOversight(
            $tenant,
            $actor,
            self::OPNAME_VIEW_PERMISSIONS,
            $requestedBranchId,
            'You are not authorized to send a reminder for this stock adjustment.',
        )) {
            return $authError;
        }

        if ($stageKey === 'draft') {
            $resp = $this->stageResolver->resolveStockAdjustmentDraftStage($tenant, $adjustment, $actor);
            if ($resp === null) {
                return $this->stageNotActionable('This stock adjustment is no longer in draft.');
            }

            return $this->buildTarget(
                documentType: 'STOCK_ADJUSTMENT',
                documentId: $adjustment->id,
                documentNumber: $adjustment->adjustment_number,
                stageKey: 'draft',
                branchId: $adjustment->branch_id,
                actionUrl: '/inventory/adjustments/'.$adjustment->id,
                responsibility: $resp,
            );
        }

        if ($stageKey === 'approval') {
            $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$adjustment->id]);
            $resp = $this->stageResolver->resolveStockAdjustmentApprovalStage($tenant, $adjustment, $actor, $activeApprovals);
            if ($resp === null) {
                return $this->stageNotActionable('This stock adjustment is not currently awaiting approval.');
            }

            $approval = $activeApprovals['STOCK_ADJUSTMENT:'.$adjustment->id] ?? null;

            return $this->buildTarget(
                documentType: 'STOCK_ADJUSTMENT',
                documentId: $adjustment->id,
                documentNumber: $adjustment->adjustment_number,
                stageKey: 'approval',
                branchId: $adjustment->branch_id,
                actionUrl: $approval instanceof ApprovalItem ? '/approvals/'.$approval->id : '/inventory/adjustments/'.$adjustment->id,
                responsibility: $resp,
            );
        }

        return $this->invalidStageKey('Invalid stage key for Stock Adjustment reminder.');
    }

    private function buildTarget(
        string $documentType,
        string $documentId,
        string $documentNumber,
        string $stageKey,
        string $branchId,
        string $actionUrl,
        DocumentResponsibilityResult $responsibility,
    ): DocumentReminderTargetResult {
        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: $documentType,
            documentId: $documentId,
            documentNumber: $documentNumber,
            stageKey: $stageKey,
            actionLabel: $responsibility->actionLabel,
            branchId: $branchId,
            actionUrl: $actionUrl,
            responsibility: $responsibility,
        ));
    }

    private function authorizeTransferOversight(
        Tenant $tenant,
        User $actor,
        BranchTransfer $transfer,
    ): ?DocumentReminderTargetResult {
        $actor->loadMissing('roles');
        $requestedBranchId = null;
        if (! $actor->isTenantAdmin()) {
            $requestedBranchId = $actor->branch_id === $transfer->destination_branch_id
                ? $transfer->destination_branch_id
                : $transfer->origin_branch_id;
        }

        return $this->authorizeOversight(
            $tenant,
            $actor,
            self::VIEW_PERMISSIONS,
            $requestedBranchId,
            'You are not authorized to send a reminder for this branch transfer.',
        );
    }

    private function authorizeOpnameOversight(
        Tenant $tenant,
        User $actor,
        StockOpname $opname,
    ): ?DocumentReminderTargetResult {
        $actor->loadMissing('roles');
        $requestedBranchId = $actor->isTenantAdmin() ? null : $opname->branch_id;

        return $this->authorizeOversight(
            $tenant,
            $actor,
            self::OPNAME_VIEW_PERMISSIONS,
            $requestedBranchId,
            'You are not authorized to send a reminder for this stock opname.',
        );
    }

    /**
     * @param  list<string>  $requiredPermissions
     */
    private function authorizeOversight(
        Tenant $tenant,
        User $actor,
        array $requiredPermissions,
        ?string $requestedBranchId,
        string $defaultMessage,
    ): ?DocumentReminderTargetResult {
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: $requiredPermissions,
            requestedBranchId: $requestedBranchId,
            isMutation: false,
            requireBranch: false,
        );

        if ($auth['ok']) {
            return null;
        }

        return DocumentReminderTargetResult::failure(
            (int) ($auth['status'] ?? Response::HTTP_FORBIDDEN),
            (string) ($auth['error'] ?? 'FORBIDDEN'),
            (string) ($auth['message'] ?? $defaultMessage),
        );
    }

    private function documentNotFound(string $message): DocumentReminderTargetResult
    {
        return DocumentReminderTargetResult::failure(
            Response::HTTP_NOT_FOUND,
            'DOCUMENT_NOT_FOUND',
            $message,
        );
    }

    private function stageNotActionable(string $message): DocumentReminderTargetResult
    {
        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'STAGE_NOT_ACTIONABLE',
            $message,
        );
    }

    private function invalidStageKey(string $message): DocumentReminderTargetResult
    {
        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'INVALID_STAGE_KEY',
            $message,
        );
    }
}
