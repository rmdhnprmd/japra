<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseRfq;
use App\Models\Tenant;
use App\Models\User;

/**
 * Coordinates Request for Quotation (RFQ) lifecycle, vendor quotes, and award conversion to PO.
 */
final class ManagePurchaseRfqAction
{
    public function __construct(
        private readonly PurchaseRfqDraftHandler $draftHandler,
        private readonly RecordRfqVendorQuoteAction $quoteAction,
        private readonly AwardPurchaseRfqAction $awardAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseRfq $rfq, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->updateDraft($tenant, $actor, $rfq, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string}
     */
    public function open(Tenant $tenant, User $actor, PurchaseRfq $rfq, ?string $ipAddress = null): array
    {
        return $this->draftHandler->open($tenant, $actor, $rfq, $ipAddress);
    }

    /**
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, PurchaseRfq $rfq, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $rfq, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string}
     */
    public function recordQuote(Tenant $tenant, User $actor, PurchaseRfq $rfq, array $data, ?string $ipAddress = null): array
    {
        return $this->quoteAction->execute($tenant, $actor, $rfq, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq, po: PurchaseOrder}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function award(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        PurchaseRfq $rfq,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        return $this->awardAction->execute($tenant, $branch, $actor, $rfq, $data, $idempotencyKey, $ipAddress);
    }
}
