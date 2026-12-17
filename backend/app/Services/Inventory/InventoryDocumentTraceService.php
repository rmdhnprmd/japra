<?php

declare(strict_types=1);

namespace App\Services\Inventory;

use App\Models\BranchTransfer;
use App\Models\StockAdjustment;
use App\Models\StockOpname;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\AbstractDocumentTraceService;
use App\Services\Shared\Documents\DocumentReminderService;

/**
 * Orchestrates DocumentTraceDto timelines for Inventory documents by delegating to cohesive stage builders.
 */
final class InventoryDocumentTraceService extends AbstractDocumentTraceService
{
    private readonly BranchTransferDocumentTraceBuilder $branchTransferBuilder;

    private readonly StockOpnameDocumentTraceBuilder $stockOpnameBuilder;

    private readonly StockAdjustmentDocumentTraceBuilder $stockAdjustmentBuilder;

    public function __construct(
        ?OperationalAccessGuard $accessGuard = null,
        ?InventoryStageResponsibilityResolver $stageResponsibilityResolver = null,
        ?DocumentReminderService $reminderService = null,
    ) {
        parent::__construct($accessGuard, $reminderService);

        $this->branchTransferBuilder = new BranchTransferDocumentTraceBuilder(
            $accessGuard,
            $stageResponsibilityResolver,
            $reminderService,
        );
        $this->stockOpnameBuilder = new StockOpnameDocumentTraceBuilder(
            $accessGuard,
            $stageResponsibilityResolver,
            $reminderService,
        );
        $this->stockAdjustmentBuilder = new StockAdjustmentDocumentTraceBuilder(
            $accessGuard,
            $stageResponsibilityResolver,
            $reminderService,
        );
    }

    /** @return array<string, mixed> */
    public function forBranchTransfer(BranchTransfer $transfer, ?User $actor = null): array
    {
        return $this->branchTransferBuilder->build($transfer, $actor);
    }

    /** @return array<string, mixed> */
    public function forStockOpname(StockOpname $opname, ?User $actor = null): array
    {
        return $this->stockOpnameBuilder->build($opname, $actor);
    }

    /** @return array<string, mixed> */
    public function forStockAdjustment(StockAdjustment $adjustment, ?User $actor = null): array
    {
        return $this->stockAdjustmentBuilder->build($adjustment, $actor);
    }
}
