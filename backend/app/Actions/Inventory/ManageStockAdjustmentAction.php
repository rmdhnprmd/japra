<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\StockAdjustment;
use App\Models\Tenant;
use App\Models\User;

/**
 * Facade delegating Stock Adjustment / Write-Off draft mutations and lifecycle transitions.
 */
final class ManageStockAdjustmentAction
{
    public const REASON_CODES = StockAdjustmentLineValidator::REASON_CODES;

    public function __construct(
        private readonly SaveStockAdjustmentDraftAction $draftAction,
        private readonly TransitionStockAdjustmentAction $transitionAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function createDraft(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->draftAction->createDraft($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, StockAdjustment $adjustment, array $data, ?string $ipAddress = null): array
    {
        return $this->draftAction->updateDraft($tenant, $actor, $adjustment, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, adjustment: StockAdjustment, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, StockAdjustment $adjustment, ?string $ipAddress = null): array
    {
        return $this->transitionAction->submit($tenant, $branch, $actor, $adjustment, $ipAddress);
    }

    /**
     * @return array{ok: true, adjustment: StockAdjustment}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, StockAdjustment $adjustment, ?string $ipAddress = null): array
    {
        return $this->transitionAction->cancel($tenant, $actor, $adjustment, $ipAddress);
    }
}
