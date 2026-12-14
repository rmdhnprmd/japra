<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;

/**
 * Manages B2B Credit Notes: Draft -> Approval Inbox (`CREDIT_NOTE`) -> Warehouse physical return -> Accountant AR reversal GL.
 */
final class ManageCreditNoteAction
{
    /**
     * Bounded Credit Note relations shared cleanly with HTTP controllers without redundant reloads.
     *
     * @var list<string>
     */
    public const API_RELATIONS = [
        'branch:id,code,name',
        'salesInvoice:id,tenant_id,customer_id,invoice_number,status,total_amount,created_at',
        'salesInvoice.customer:id,code,name,pic_name,location_name,avatar_data_url,address,phone_number,contact_email,tax_id_npwp',
        'creator:id,full_name,avatar_data_url',
        'approver:id,full_name',
        'returnReceiver:id,full_name',
        'poster:id,full_name',
        'lines.product:id,sku,name',
    ];

    private readonly CreditNoteSupport $cnSupport;

    private readonly CreditNoteDraftHandler $draftHandler;

    private readonly CreditNoteReturnHandler $returnHandler;

    private readonly CreditNotePostingHandler $postingHandler;

    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SecurityAuditLogger $auditLogger,
        ?CreditNoteSupport $cnSupport = null,
        ?CreditNoteDraftHandler $draftHandler = null,
        ?CreditNoteReturnHandler $returnHandler = null,
        ?CreditNotePostingHandler $postingHandler = null,
    ) {
        $this->cnSupport = $cnSupport ?? new CreditNoteSupport($this->support);
        $this->draftHandler = $draftHandler ?? new CreditNoteDraftHandler(
            $this->numberGenerator,
            $this->approvalWorkflow,
            $this->sodEngine,
            $this->auditLogger,
            $this->cnSupport,
        );
        $this->returnHandler = $returnHandler ?? new CreditNoteReturnHandler(
            $this->valuation,
            $this->ledger,
            $this->sodEngine,
            $this->auditLogger,
            $this->cnSupport,
        );
        $this->postingHandler = $postingHandler ?? new CreditNotePostingHandler(
            $this->support,
            $this->ledger,
            $this->sodEngine,
            $this->roleDirectory,
            $this->auditLogger,
            $this->cnSupport,
        );
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->create($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, CreditNote $cn, array $data, ?string $ipAddress = null): array
    {
        return $this->draftHandler->update($tenant, $actor, $cn, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, credit_note: CreditNote, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        return $this->draftHandler->submit($tenant, $branch, $actor, $cn, $ipAddress);
    }

    /**
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        return $this->draftHandler->cancel($tenant, $actor, $cn, $ipAddress);
    }

    /**
     * Warehouse receives physical goods returned on an APPROVED Credit Note (PRD 19 §6.3).
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function receiveReturn(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        return $this->returnHandler->receiveReturn($tenant, $branch, $actor, $cn, $ipAddress);
    }

    /**
     * Accountant posts AR reversal GL entry on an APPROVED Credit Note.
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function postReversal(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        return $this->postingHandler->postReversal($tenant, $branch, $actor, $cn, $ipAddress);
    }
}
