<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;

/**
 * Verifies Accounts Receivable (AR) customer settlements with strict SoD enforcement (PRD 03 §6.4.1 & PRD 10 rows 44-46).
 */
final class VerifyArAction
{
    private readonly ArVerificationSupport $arSupport;

    private readonly ArSettlementHandler $settlementHandler;

    private readonly ArEscalationHandler $escalationHandler;

    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
        ?ArVerificationSupport $arSupport = null,
        ?ArSettlementHandler $settlementHandler = null,
        ?ArEscalationHandler $escalationHandler = null,
        ?DocumentNumberGenerator $numberGenerator = null,
    ) {
        $this->arSupport = $arSupport ?? new ArVerificationSupport($this->sodEngine, $this->roleDirectory, $this->approvalWorkflow);
        $this->settlementHandler = $settlementHandler ?? new ArSettlementHandler($this->arSupport, $this->ledger, $this->support, $this->auditLogger, $numberGenerator);
        $this->escalationHandler = $escalationHandler ?? new ArEscalationHandler($this->arSupport, $this->approvalWorkflow);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice, owner_approved: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verify(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->settlementHandler->verify($tenant, $branch, $actor, $invoice, $data, $ipAddress);
    }

    /**
     * Escalates AR Verification to Tenant Admin Approval Inbox when no independent branch verifier is available.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestEscalatedVerification(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->escalationHandler->requestEscalatedVerification($tenant, $branch, $actor, $invoice, $data, $ipAddress);
    }

    public function applyVerifiedSettlement(
        Tenant $tenant,
        User $actor,
        SalesInvoice $invoice,
        CashBankAccount $account,
        float $payAmount,
        string $paymentDate,
        string $reference,
        ?string $notes = null,
        bool $ownerApproved = false,
        ?string $ipAddress = null,
        bool $allowOverpayment = false,
        ?string $approvalItemId = null,
        ?string $paymentProofAttachmentKey = null,
    ): SalesInvoice {
        return $this->settlementHandler->applyVerifiedSettlement(
            tenant: $tenant,
            actor: $actor,
            invoice: $invoice,
            account: $account,
            payAmount: $payAmount,
            paymentDate: $paymentDate,
            reference: $reference,
            notes: $notes,
            ownerApproved: $ownerApproved,
            ipAddress: $ipAddress,
            allowOverpayment: $allowOverpayment,
            approvalItemId: $approvalItemId,
            paymentProofAttachmentKey: $paymentProofAttachmentKey,
        );
    }
}
