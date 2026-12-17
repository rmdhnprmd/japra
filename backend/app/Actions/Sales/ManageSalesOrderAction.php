<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;

/**
 * Manages B2B Sales Order drafts, credit-limit checks, committed_qty reservation, and Approval routing (PRD 22 §3.2).
 */
final class ManageSalesOrderAction
{
    private readonly SalesOrderSupport $orderSupport;

    private readonly SalesOrderStockCoordinator $stockCoordinator;

    private readonly SalesOrderDraftHandler $draftHandler;

    private readonly SalesOrderSubmissionHandler $submissionHandler;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly InventoryValuationStrategy $valuation,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        ?SalesOrderSupport $orderSupport = null,
        ?SalesOrderStockCoordinator $stockCoordinator = null,
        ?SalesOrderDraftHandler $draftHandler = null,
        ?SalesOrderSubmissionHandler $submissionHandler = null,
        ?TransactionCurrencyResolver $currencyResolver = null,
    ) {
        $this->orderSupport = $orderSupport ?? new SalesOrderSupport($this->support, $this->auditLogger);
        $this->stockCoordinator = $stockCoordinator ?? new SalesOrderStockCoordinator($this->valuation);
        $this->draftHandler = $draftHandler ?? new SalesOrderDraftHandler(
            $this->numberGenerator,
            $this->support,
            $this->orderSupport,
            $currencyResolver ?? app(TransactionCurrencyResolver::class),
        );
        $this->submissionHandler = $submissionHandler ?? new SalesOrderSubmissionHandler(
            $this->support,
            $this->approvalWorkflow,
            $this->orderSupport,
            $this->stockCoordinator,
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $idempotencyKey, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SalesOrder $so, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->updateDraft($tenant, $actor, $so, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, order: SalesOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SalesOrder $so, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $so, $ipAddress);
    }

    /**
     * Submits a DRAFT Sales Order: checks customer credit limit, reserves committed_qty, and either
     * directly confirms (un-discounted CASH) or routes through Approval Inbox (`SO`).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, order: SalesOrder, approval_item_id: ?string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string, details?: array<string, mixed>}
     */
    public function submit(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesOrder $so,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        return $this->submissionHandler->submit($tenant, $branch, $actor, $so, $data, $ipAddress);
    }

    public function releaseCommittedStock(SalesOrder $so): void
    {
        $this->stockCoordinator->releaseCommittedStock($so);
    }
}
