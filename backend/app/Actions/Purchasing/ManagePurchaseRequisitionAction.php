<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Models\User;

/**
 * Coordinates Purchase Requisition lifecycle operations and PO conversion.
 */
final class ManagePurchaseRequisitionAction
{
    public function __construct(
        private readonly PurchaseRequisitionDraftHandler $draftHandler,
        private readonly ConvertRequisitionToPoAction $convertAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseRequisition $pr, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->updateDraft($tenant, $actor, $pr, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, requisition: PurchaseRequisition, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, PurchaseRequisition $pr, ?string $ipAddress = null): array
    {
        return $this->draftHandler->submit($tenant, $branch, $actor, $pr, $ipAddress);
    }

    /**
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, PurchaseRequisition $pr, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $pr, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, requisition: PurchaseRequisition, po: PurchaseOrder}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function convertToPo(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PurchaseRequisition $pr,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        return $this->convertAction->execute($tenant, $branch, $actor, $pr, $data, $idempotencyKey, $ipAddress);
    }
}
