<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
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

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly SalesStageResponsibilityResolver $stageResolver,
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

        return match ($type) {
            'SALES_QUOTATION' => $this->resolveForQuotation($tenant, $actor, $documentId, $stage),
            'SALES_ORDER' => $this->resolveForSalesOrder($tenant, $actor, $documentId, $stage),
            'SALES_INVOICE' => $this->resolveForSalesInvoice($tenant, $actor, $documentId, $stage),
            'CREDIT_NOTE' => $this->resolveForCreditNote($tenant, $actor, $documentId, $stage),
            default => DocumentReminderTargetResult::failure(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'UNSUPPORTED_DOCUMENT_TYPE',
                'Unsupported document type for reminder.',
            ),
        };
    }

    private function resolveForQuotation(Tenant $tenant, User $actor, string $quotationId, string $stageKey): DocumentReminderTargetResult
    {
        $sq = SalesQuotation::query()->where('tenant_id', $tenant->id)->find($quotationId);
        if (! $sq instanceof SalesQuotation) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Sales Quotation was not found.');
        }

        if (($authError = $this->authorizeOversight($tenant, $actor, $sq->branch_id)) !== null) {
            return $authError;
        }

        if ($stageKey !== 'quotation') {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Sales Quotation reminder.');
        }

        $responsibility = $this->stageResolver->resolveQuotationStage($tenant, $sq, $actor);
        if ($responsibility === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Sales Quotation is no longer awaiting action.');
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: 'SALES_QUOTATION',
            documentId: $sq->id,
            documentNumber: $sq->quotation_number,
            stageKey: 'quotation',
            actionLabel: $responsibility->actionLabel,
            branchId: $sq->branch_id,
            actionUrl: '/sales/quotations/'.$sq->id,
            responsibility: $responsibility,
        ));
    }

    private function resolveForSalesOrder(Tenant $tenant, User $actor, string $soId, string $stageKey): DocumentReminderTargetResult
    {
        $so = SalesOrder::query()
            ->with(['lines:id,sales_order_id,ordered_qty,delivered_qty', 'deliveryOrders:id,sales_order_id,status', 'salesInvoices:id,sales_order_id,status,total_amount'])
            ->where('tenant_id', $tenant->id)
            ->find($soId);

        if (! $so instanceof SalesOrder) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Sales Order was not found.');
        }

        if (($authError = $this->authorizeOversight($tenant, $actor, $so->branch_id)) !== null) {
            return $authError;
        }

        if ($stageKey === 'so') {
            $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$so->id]);
            $responsibility = $this->stageResolver->resolveSoStage($tenant, $so, $actor, $activeApprovals);
            if ($responsibility === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Sales Order stage is no longer awaiting action.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'SALES_ORDER',
                documentId: $so->id,
                documentNumber: $so->so_number,
                stageKey: 'so',
                actionLabel: $responsibility->actionLabel,
                branchId: $so->branch_id,
                actionUrl: '/sales/orders/'.$so->id,
                responsibility: $responsibility,
            ));
        }

        if ($stageKey === 'delivery') {
            $deliveryStatus = $this->computeDeliveryStageStatus($so);
            $responsibility = $this->stageResolver->resolveDeliveryStage($tenant, $so, $deliveryStatus, $actor);
            if ($responsibility === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'Warehouse dispatch is not currently awaiting action for this Sales Order.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'SALES_ORDER',
                documentId: $so->id,
                documentNumber: $so->so_number,
                stageKey: 'delivery',
                actionLabel: $responsibility->actionLabel,
                branchId: $so->branch_id,
                actionUrl: '/sales/orders/'.$so->id,
                responsibility: $responsibility,
            ));
        }

        if ($stageKey === 'invoice') {
            $invoiceStatus = $this->computeInvoiceStageStatus($so);
            $responsibility = $this->stageResolver->resolveInvoiceStage($tenant, $so, $invoiceStatus, $actor);
            if ($responsibility === null) {
                return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'Invoicing is not currently awaiting action for this Sales Order.');
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'SALES_ORDER',
                documentId: $so->id,
                documentNumber: $so->so_number,
                stageKey: 'invoice',
                actionLabel: $responsibility->actionLabel,
                branchId: $so->branch_id,
                actionUrl: '/sales/orders/'.$so->id,
                responsibility: $responsibility,
            ));
        }

        return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Sales Order reminder.');
    }

    private function resolveForSalesInvoice(Tenant $tenant, User $actor, string $invoiceId, string $stageKey): DocumentReminderTargetResult
    {
        $invoice = SalesInvoice::query()
            ->with('salesOrder:id,approved_by')
            ->where('tenant_id', $tenant->id)
            ->find($invoiceId);

        if (! $invoice instanceof SalesInvoice) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Sales Invoice was not found.');
        }

        if (($authError = $this->authorizeOversight($tenant, $actor, $invoice->branch_id)) !== null) {
            return $authError;
        }

        if ($stageKey !== 'ar_settlement') {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Sales Invoice reminder.');
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$invoice->id]);
        $resolved = $this->stageResolver->resolveArStage($tenant, $invoice, $actor, $activeApprovals);
        if ($resolved === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Sales Invoice is not currently awaiting AR verification.');
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: $resolved['document_type'],
            documentId: $resolved['document_id'],
            documentNumber: $resolved['document_number'],
            stageKey: 'ar_settlement',
            actionLabel: $resolved['responsibility']->actionLabel,
            branchId: $invoice->branch_id,
            actionUrl: $resolved['action_url'],
            responsibility: $resolved['responsibility'],
        ));
    }

    private function resolveForCreditNote(Tenant $tenant, User $actor, string $cnId, string $stageKey): DocumentReminderTargetResult
    {
        $cn = CreditNote::query()
            ->with('lines:id,credit_note_id,return_condition')
            ->where('tenant_id', $tenant->id)
            ->find($cnId);

        if (! $cn instanceof CreditNote) {
            return DocumentReminderTargetResult::failure(Response::HTTP_NOT_FOUND, 'DOCUMENT_NOT_FOUND', 'Credit Note was not found.');
        }

        if (($authError = $this->authorizeOversight($tenant, $actor, $cn->branch_id)) !== null) {
            return $authError;
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$cn->id]);

        $responsibility = match ($stageKey) {
            'cn_approval' => $this->stageResolver->resolveCnApprovalStage($tenant, $cn, $actor, $activeApprovals),
            'return_receipt' => $this->stageResolver->resolveCnReturnReceiptStage($tenant, $cn, $actor),
            'cn_posting' => $this->stageResolver->resolveCnPostingStage($tenant, $cn, $actor),
            default => null,
        };

        if (! in_array($stageKey, ['cn_approval', 'return_receipt', 'cn_posting'], true)) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_STAGE_KEY', 'Invalid stage key for Credit Note reminder.');
        }

        if ($responsibility === null) {
            return DocumentReminderTargetResult::failure(Response::HTTP_UNPROCESSABLE_ENTITY, 'STAGE_NOT_ACTIONABLE', 'This Credit Note stage is no longer awaiting action.');
        }

        return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
            documentType: 'CREDIT_NOTE',
            documentId: $cn->id,
            documentNumber: $cn->cn_number,
            stageKey: $stageKey,
            actionLabel: $responsibility->actionLabel,
            branchId: $cn->branch_id,
            actionUrl: '/sales/credit-notes/'.$cn->id,
            responsibility: $responsibility,
        ));
    }

    private function authorizeOversight(Tenant $tenant, User $actor, ?string $branchId): ?DocumentReminderTargetResult
    {
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: self::VIEW_PERMISSIONS,
            requestedBranchId: $branchId,
            isMutation: false,
            requireBranch: false,
        );

        if ($auth['ok']) {
            return null;
        }

        return DocumentReminderTargetResult::failure(
            (int) ($auth['status'] ?? Response::HTTP_FORBIDDEN),
            (string) ($auth['error'] ?? 'FORBIDDEN'),
            (string) ($auth['message'] ?? 'You are not authorized to send a reminder for this document.'),
        );
    }

    private function computeDeliveryStageStatus(SalesOrder $so): string
    {
        $postedDos = $so->deliveryOrders->filter(static fn ($d): bool => $d->status !== 'CANCELLED');
        $orderedQty = (float) $so->lines->sum('ordered_qty');
        $deliveredQty = (float) $so->lines->sum('delivered_qty');
        $remainingQty = max(0.0, round($orderedQty - $deliveredQty, 4));
        $isFullyDelivered = ($orderedQty > 0 && $remainingQty <= 0.0001)
            || (in_array($so->status, ['DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true) && $postedDos->isNotEmpty());

        if ($postedDos->isNotEmpty() && $isFullyDelivered) {
            return 'completed';
        }

        if ($postedDos->isNotEmpty() || $deliveredQty > 0) {
            return 'partial';
        }

        return 'pending';
    }

    private function computeInvoiceStageStatus(SalesOrder $so): string
    {
        $activeInvoices = $so->salesInvoices->filter(
            static fn ($inv): bool => ! in_array($inv->status, ['VOIDED', 'CANCELLED'], true),
        );
        $issuedInvoices = $activeInvoices->filter(
            static fn ($inv): bool => in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID', 'PAID'], true),
        );

        if ($activeInvoices->isEmpty()) {
            return 'pending';
        }

        if ($issuedInvoices->isEmpty()) {
            return 'active';
        }

        $issuedTotal = (float) $issuedInvoices->sum('total_amount');
        if (($issuedTotal + 0.01) < (float) $so->total_amount && ! in_array($so->status, ['INVOICED', 'PARTIALLY_PAID', 'PAID'], true)) {
            return 'partial';
        }

        return 'completed';
    }
}
