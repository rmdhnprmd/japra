<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;

/**
 * Facade managing Vendor Debit Notes & Purchase Returns: Draft -> Approval Inbox (`DEBIT_NOTE`) ->
 * Warehouse physical return dispatch -> Accountant AP adjustment GL posting.
 */
final class ManageDebitNoteAction
{
    private readonly DebitNoteSupport $dnSupport;

    private readonly DebitNoteDraftHandler $draftHandler;

    private readonly DebitNoteReturnHandler $returnHandler;

    private readonly DebitNotePostingHandler $postingHandler;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        ?DebitNoteSupport $dnSupport = null,
        ?DebitNoteDraftHandler $draftHandler = null,
        ?DebitNoteReturnHandler $returnHandler = null,
        ?DebitNotePostingHandler $postingHandler = null,
    ) {
        $this->dnSupport = $dnSupport ?? new DebitNoteSupport;
        $this->draftHandler = $draftHandler ?? new DebitNoteDraftHandler(
            $this->numberGenerator,
            $this->approvalWorkflow,
            $this->sodEngine,
            $this->auditLogger,
            $this->dnSupport,
        );
        $this->returnHandler = $returnHandler ?? new DebitNoteReturnHandler(
            $this->valuation,
            $this->ledger,
            $this->sodEngine,
            $this->auditLogger,
            $this->dnSupport,
        );
        $this->postingHandler = $postingHandler ?? new DebitNotePostingHandler(
            $this->ledger,
            $this->sodEngine,
            $this->auditLogger,
            $this->dnSupport,
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, DebitNote $dn, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->update($tenant, $actor, $dn, $data, $ipAddress);
    }

    /** @return array{ok: true, debit_note: DebitNote, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    public function submit(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        return $this->draftHandler->submit($tenant, $branch, $actor, $dn, $ipAddress);
    }

    /** @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, error: string, message: string} */
    public function cancel(Tenant $tenant, User $actor, DebitNote $dn, ?string $reason = null, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $dn, $reason, $ipAddress);
    }

    /** @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    public function dispatchReturn(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        return $this->returnHandler->dispatchReturn($tenant, $branch, $actor, $dn, $ipAddress);
    }

    /** @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    public function postAdjustment(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        return $this->postingHandler->postAdjustment($tenant, $branch, $actor, $dn, $ipAddress);
    }
}
