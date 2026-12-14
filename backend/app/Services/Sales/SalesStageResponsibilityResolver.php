<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\ApprovalItem;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Shared\Documents\ActiveApprovalLoader;
use App\Services\Shared\Documents\DocumentResponsibilityResolver;
use App\Services\Shared\Documents\DocumentResponsibilityResult;
use Illuminate\Support\Collection;

/**
 * Single source of truth for Sales O2C and Credit Note stage-to-responsibility mapping.
 * Mirrors runtime ManageSalesOrderAction, DispatchDeliveryOrderAction, SalesInvoiceController,
 * VerifyArAction, and ManageCreditNoteAction RBAC/tier/SoD guards.
 */
final class SalesStageResponsibilityResolver
{
    /** @var list<string> */
    private const SALES_APPROVAL_SUBJECT_TYPES = ['SO', 'AR_VERIFICATION', 'CREDIT_NOTE'];

    /** @var list<string> */
    private const SALES_APPROVAL_STATUSES = ['PENDING', 'PENDING_APPROVAL', 'IN_REVIEW', 'ESCALATED'];

    public function __construct(
        private readonly DocumentResponsibilityResolver $responsibilityResolver,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly ?ActiveApprovalLoader $activeApprovalLoader = null,
        private readonly ?SalesArStageResponsibilityResolver $arStageResolver = null,
        private readonly ?SalesCreditNoteStageResponsibilityResolver $cnStageResolver = null,
    ) {}

    /**
     * Eagerly loads active/escalated ApprovalItems for Sales documents in one query.
     *
     * @param  list<string|null>  $subjectIds
     * @return array<string, ApprovalItem> Keyed by "{SUBJECT_TYPE}:{subject_id}"
     */
    public function loadActiveApprovals(string $tenantId, array $subjectIds): array
    {
        $loader = $this->activeApprovalLoader ?? new ActiveApprovalLoader;

        return $loader->load(
            tenantId: $tenantId,
            subjectTypes: self::SALES_APPROVAL_SUBJECT_TYPES,
            subjectIds: $subjectIds,
            statuses: self::SALES_APPROVAL_STATUSES,
        );
    }

    public function resolveQuotationStage(
        Tenant $tenant,
        SalesQuotation $sq,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($sq->converted_sales_order_id !== null || ! in_array($sq->status, ['DRAFT', 'SENT', 'ACCEPTED'], true)) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $sq->branch_id,
            actionLabel: $sq->status === 'DRAFT' ? 'Send or Convert Quotation' : 'Convert Quotation to SO',
            requiredPermissions: ['sales.create_order'],
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Sales'],
        );
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveSoStage(
        Tenant $tenant,
        SalesOrder $so,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        if ($so->status !== 'PENDING_APPROVAL') {
            return null;
        }

        $approval = $activeApprovals['SO:'.$so->id] ?? null;
        $tier = max(1, (int) ($approval?->tier_level ?? 1));

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $so->branch_id,
            actionLabel: sprintf('Tier %d SO Approval', $tier),
            approvalTier: $tier,
            excludedUserIds: array_values(array_filter([$so->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
        );
    }

    public function resolveDeliveryStage(
        Tenant $tenant,
        SalesOrder $so,
        string $deliveryStageStatus,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        $dispatchable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID'], true);
        if (! $dispatchable || ! in_array($deliveryStageStatus, ['pending', 'partial'], true)) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $so->branch_id,
            actionLabel: 'Dispatch Delivery Order',
            requiredPermissions: ['inventory.dispatch_outbound'],
            excludedUserIds: array_values(array_filter([$so->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse'],
        );
    }

    public function resolveInvoiceStage(
        Tenant $tenant,
        SalesOrder $so,
        string $invoiceStageStatus,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        $invoiceable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED', 'DELIVERED'], true);
        if (! $invoiceable || ! in_array($invoiceStageStatus, ['pending', 'partial'], true)) {
            return null;
        }

        $hasActiveAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $so->branch_id);
        $requiredPermissions = $hasActiveAccountant
            ? ['sales.create_invoice']
            : ['sales.create_invoice', 'approvals.approve_level1'];

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $so->branch_id,
            actionLabel: 'Issue Sales Invoice',
            requiredPermissions: $requiredPermissions,
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Accountant', 'Sales'],
        );
    }

    /**
     * Resolves AR Settlement verification responsibility mirroring VerifyArAction guards.
     *
     * @param  array<string, ApprovalItem>  $activeApprovals
     * @return ?array{
     *   responsibility: DocumentResponsibilityResult,
     *   document_type: string,
     *   document_id: string,
     *   document_number: string,
     *   action_url: string
     * }
     */
    public function resolveArStage(
        Tenant $tenant,
        ?SalesInvoice $invoice,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?array {
        return $this->arResolver()->resolve($tenant, $invoice, $viewer, $activeApprovals);
    }

    public function needsPhysicalReceipt(CreditNote $cn): bool
    {
        return $this->cnResolver()->needsPhysicalReceipt($cn);
    }

    /**
     * @param  array<string, ApprovalItem>  $activeApprovals
     */
    public function resolveCnApprovalStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
        array $activeApprovals = [],
    ): ?DocumentResponsibilityResult {
        return $this->cnResolver()->resolveApprovalStage($tenant, $cn, $viewer, $activeApprovals);
    }

    public function resolveCnReturnReceiptStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        return $this->cnResolver()->resolveReturnReceiptStage($tenant, $cn, $viewer);
    }

    public function resolveCnPostingStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        return $this->cnResolver()->resolvePostingStage($tenant, $cn, $viewer);
    }

    /**
     * Deterministically selects the canonical open invoice for multi-invoice SOs.
     *
     * @param  Collection<int, SalesInvoice>  $candidates
     */
    public function pickCanonicalInvoice(Collection $candidates, ?SalesInvoice $focusedInvoice = null): ?SalesInvoice
    {
        if ($candidates->isEmpty()) {
            return null;
        }

        if ($focusedInvoice instanceof SalesInvoice) {
            $match = $candidates->first(static fn (SalesInvoice $inv): bool => $inv->id === $focusedInvoice->id);
            if ($match instanceof SalesInvoice) {
                return $match;
            }
        }

        return $candidates->sortBy('created_at')->first();
    }

    private function arResolver(): SalesArStageResponsibilityResolver
    {
        return $this->arStageResolver ?? new SalesArStageResponsibilityResolver(
            $this->responsibilityResolver,
            $this->roleDirectory,
            $this->approvalWorkflow,
        );
    }

    private function cnResolver(): SalesCreditNoteStageResponsibilityResolver
    {
        return $this->cnStageResolver ?? new SalesCreditNoteStageResponsibilityResolver(
            $this->responsibilityResolver,
            $this->roleDirectory,
        );
    }
}
