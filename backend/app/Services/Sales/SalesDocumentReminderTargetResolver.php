<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
use App\Services\Shared\Documents\DocumentStageResponsibility;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sales module target resolver for POST /api/v1/documents/reminders.
 */
final class SalesDocumentReminderTargetResolver implements DocumentReminderTargetResolverInterface
{
    /** @var list<string> */
    private const SUPPORTED_TYPES = ['SALES_QUOTATION', 'SALES_ORDER', 'SALES_INVOICE', 'CREDIT_NOTE'];

    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'sales.view',
        'sales.create_order',
        'sales.create_invoice',
        'sales.verify_ar',
        'inventory.dispatch_outbound',
        'inventory.receive_stock',
        'finance.view',
        'finance.journal_create',
        'approvals.approve_level1',
    ];

    private readonly SalesOrderReminderTargetResolver $orderReminderResolver;

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SalesStageResponsibilityResolver $stageResolver,
        ?SalesOrderReminderTargetResolver $orderReminderResolver = null,
    ) {
        $this->orderReminderResolver = $orderReminderResolver ?? new SalesOrderReminderTargetResolver($stageResolver);
    }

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
        if (! $this->supports($type)) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'UNSUPPORTED_DOCUMENT_TYPE',
                'Unsupported document type for reminder.',
            );
        }

        $auth = $this->authorizeOversight($tenant, $actor);
        if (! $auth['ok']) {
            return $auth['failure'];
        }

        $branch = $auth['branch'];
        $stage = strtolower(trim($stageKey));

        return match ($type) {
            'SALES_QUOTATION' => $this->resolveForQuotation($tenant, $actor, $branch, $documentId, $stage),
            'SALES_ORDER' => $this->orderReminderResolver->resolve($tenant, $actor, $branch, $documentId, $stage),
            'SALES_INVOICE' => $this->resolveForSalesInvoice($tenant, $actor, $branch, $documentId, $stage),
            'CREDIT_NOTE' => $this->resolveForCreditNote($tenant, $actor, $branch, $documentId, $stage),
        };
    }

    private function resolveForQuotation(
        Tenant $tenant,
        User $actor,
        ?Branch $branch,
        string $quotationId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $sq = SalesQuotation::query()
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($quotationId);

        if (! $sq instanceof SalesQuotation) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Sales Quotation was not found.');
        }

        if ($stageKey !== 'quotation') {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Sales Quotation reminder.');
        }

        $responsibility = $this->stageResolver->resolveQuotationStage($tenant, $sq, $actor);
        if ($responsibility === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Sales Quotation is no longer awaiting action.');
        }

        return $this->buildTargetResult(
            documentType: 'SALES_QUOTATION',
            documentId: $sq->id,
            documentNumber: $sq->quotation_number,
            stageKey: 'quotation',
            branchId: $sq->branch_id,
            actionUrl: '/sales/quotations/'.$sq->id,
            responsibility: $responsibility,
        );
    }

    private function resolveForSalesInvoice(
        Tenant $tenant,
        User $actor,
        ?Branch $branch,
        string $invoiceId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $invoice = SalesInvoice::query()
            ->with('salesOrder:id,approved_by')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($invoiceId);

        if (! $invoice instanceof SalesInvoice) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Sales Invoice was not found.');
        }

        if ($stageKey !== 'ar_settlement') {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Sales Invoice reminder.');
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$invoice->id]);
        $resolved = $this->stageResolver->resolveArStage($tenant, $invoice, $actor, $activeApprovals);
        if ($resolved === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Sales Invoice is not currently awaiting AR verification.');
        }

        return $this->buildTargetResult(
            documentType: $resolved['document_type'],
            documentId: $resolved['document_id'],
            documentNumber: $resolved['document_number'],
            stageKey: 'ar_settlement',
            branchId: $invoice->branch_id,
            actionUrl: $resolved['action_url'],
            responsibility: $resolved['responsibility'],
        );
    }

    private function resolveForCreditNote(
        Tenant $tenant,
        User $actor,
        ?Branch $branch,
        string $cnId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $cn = CreditNote::query()
            ->with('lines:id,credit_note_id,return_condition')
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->find($cnId);

        if (! $cn instanceof CreditNote) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Credit Note was not found.');
        }

        if (! in_array($stageKey, ['cn_approval', 'return_receipt', 'cn_posting'], true)) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Credit Note reminder.');
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$cn->id]);
        $responsibility = match ($stageKey) {
            'cn_approval' => $this->stageResolver->resolveCnApprovalStage($tenant, $cn, $actor, $activeApprovals),
            'return_receipt' => $this->stageResolver->resolveCnReturnReceiptStage($tenant, $cn, $actor),
            'cn_posting' => $this->stageResolver->resolveCnPostingStage($tenant, $cn, $actor),
        };

        if ($responsibility === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Credit Note stage is no longer awaiting action.');
        }

        return $this->buildTargetResult(
            documentType: 'CREDIT_NOTE',
            documentId: $cn->id,
            documentNumber: $cn->cn_number,
            stageKey: $stageKey,
            branchId: $cn->branch_id,
            actionUrl: '/sales/credit-notes/'.$cn->id,
            responsibility: $responsibility,
        );
    }

    private function buildTargetResult(
        string $documentType,
        string $documentId,
        string $documentNumber,
        string $stageKey,
        string $branchId,
        string $actionUrl,
        DocumentStageResponsibility $responsibility,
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

    /**
     * Authorizes oversight permission and branch scope BEFORE looking up a document by UUID.
     *
     * @return array{ok: true, branch: ?Branch}|array{ok: false, failure: DocumentReminderTargetResult}
     */
    private function authorizeOversight(Tenant $tenant, User $actor): array
    {
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );

        if ($auth['ok']) {
            return ['ok' => true, 'branch' => $auth['branch']];
        }

        $block = $auth['block'] ?? null;

        return [
            'ok' => false,
            'failure' => DocumentReminderTargetResult::failure(
                (int) ($auth['status'] ?? Response::HTTP_FORBIDDEN),
                (string) ($auth['error'] ?? ($block instanceof StructuredBlockPayload ? $block->ruleCode->value : 'FORBIDDEN')),
                (string) ($auth['message'] ?? ($block instanceof StructuredBlockPayload ? $block->userMessage : 'You are not authorized to send a reminder for this document.')),
            ),
        ];
    }
}
