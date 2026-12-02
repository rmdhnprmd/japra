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
        if ($sq->converted_sales_order_id !== null) {
            return null;
        }

        if (! in_array($sq->status, ['DRAFT', 'SENT', 'ACCEPTED'], true)) {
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
        if ($so->status === 'DRAFT') {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $so->branch_id,
                actionLabel: 'Submit Sales Order',
                requiredPermissions: ['sales.create_order'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Sales'],
            );
        }

        if ($so->status === 'PENDING_APPROVAL') {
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

        return null;
    }

    public function resolveDeliveryStage(
        Tenant $tenant,
        SalesOrder $so,
        string $deliveryStageStatus,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        $dispatchable = in_array($so->status, ['CONFIRMED', 'PARTIALLY_DELIVERED'], true);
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
        if (! $invoice instanceof SalesInvoice) {
            return null;
        }

        if (! in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
            return null;
        }

        $openBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 2));
        if ($openBalance <= 0.01) {
            return null;
        }

        $escalation = $activeApprovals['AR_VERIFICATION:'.$invoice->id] ?? null;
        if ($escalation instanceof ApprovalItem) {
            $tier = max(2, (int) $escalation->tier_level);
            $responsibility = $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $invoice->branch_id,
                actionLabel: sprintf('Tier %d AR Verification Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_values(array_filter([$invoice->created_by])),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Tenant Admin'],
            );
        } else {
            $invoice->loadMissing('salesOrder:id,approved_by');
            $isStrict = strtoupper((string) $tenant->sod_profile) === 'STRICT';
            $parentSoApprover = $invoice->salesOrder?->approved_by;

            $excluded = array_values(array_filter([$invoice->created_by]));
            if ($isStrict && $parentSoApprover !== null && $parentSoApprover !== '') {
                $excluded[] = $parentSoApprover;
                $excluded = array_values(array_unique($excluded));
            }

            $hasActiveAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $invoice->branch_id);
            $rule = $this->approvalWorkflow->resolveRule($tenant->id, 'SALES_INVOICE');
            $managerLimit = $rule !== null ? (float) $rule->manager_limit : ApprovalWorkflowService::DEFAULT_MANAGER_LIMIT;
            $exceedsBmLimit = $openBalance > $managerLimit;

            if ($hasActiveAccountant && ($isStrict || $exceedsBmLimit)) {
                // Case 1 (Strict + Accountant) & Case 2 (Accountant + > BM limit in any profile): Accountant only
                $responsibility = $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $invoice->branch_id,
                    actionLabel: 'Verify AR Settlement',
                    requiredPermissions: ['sales.verify_ar'],
                    excludedUserIds: $excluded,
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Accountant'],
                );
            } elseif (! $hasActiveAccountant && $exceedsBmLimit) {
                // Case 3a (No Accountant + > BM limit): escalate directly to Tier 2 Tenant Admin
                $responsibility = $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $invoice->branch_id,
                    actionLabel: 'Tier 2 AR Verification Approval',
                    approvalTier: 2,
                    excludedUserIds: array_values(array_filter([$invoice->created_by])),
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Tenant Admin'],
                );
            } else {
                // Case 3b / Case 4: Branch-level Accountant or Branch Manager
                $branchResponsibility = $this->responsibilityResolver->resolve(
                    tenant: $tenant,
                    branchId: $invoice->branch_id,
                    actionLabel: 'Verify AR Settlement',
                    requiredPermissions: ['sales.verify_ar', 'approvals.approve_level1'],
                    excludedUserIds: $excluded,
                    viewer: $viewer,
                    isMutation: true,
                    fallbackRoleLabels: ['Accountant', 'Branch Manager'],
                );

                // In Strict SoD without an Accountant, if the BM who approved parent SO was excluded
                // leaving 0 eligible branch-level verifiers, escalate to Tier 2 Tenant Admin.
                if (
                    ! $hasActiveAccountant
                    && $isStrict
                    && $parentSoApprover !== null
                    && $parentSoApprover !== ''
                    && $branchResponsibility->eligibleUsers === []
                ) {
                    $responsibility = $this->responsibilityResolver->resolve(
                        tenant: $tenant,
                        branchId: $invoice->branch_id,
                        actionLabel: 'Tier 2 AR Verification Approval',
                        approvalTier: 2,
                        excludedUserIds: array_values(array_filter([$invoice->created_by])),
                        viewer: $viewer,
                        isMutation: true,
                        fallbackRoleLabels: ['Tenant Admin'],
                    );
                } else {
                    $responsibility = $branchResponsibility;
                }
            }
        }

        return [
            'responsibility' => $responsibility,
            'document_type' => 'SALES_INVOICE',
            'document_id' => $invoice->id,
            'document_number' => $invoice->invoice_number,
            'action_url' => '/sales/invoices/'.$invoice->id,
        ];
    }

    public function needsPhysicalReceipt(CreditNote $cn): bool
    {
        $cn->loadMissing('lines:id,credit_note_id,return_condition');

        return $cn->lines->contains(
            static fn ($line): bool => in_array((string) $line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true),
        );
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
        if ($cn->status === 'DRAFT') {
            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $cn->branch_id,
                actionLabel: 'Submit Credit Note',
                requiredPermissions: ['sales.create_order'],
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: ['Sales'],
            );
        }

        if ($cn->status === 'PENDING_APPROVAL') {
            $approval = $activeApprovals['CREDIT_NOTE:'.$cn->id] ?? null;
            $tier = max(1, (int) ($approval?->tier_level ?? 1));

            return $this->responsibilityResolver->resolve(
                tenant: $tenant,
                branchId: $cn->branch_id,
                actionLabel: sprintf('Tier %d Credit Note Approval', $tier),
                approvalTier: $tier,
                excludedUserIds: array_values(array_filter([$cn->created_by])),
                viewer: $viewer,
                isMutation: true,
                fallbackRoleLabels: [$tier <= 1 ? 'Branch Manager' : 'Tenant Admin'],
            );
        }

        return null;
    }

    public function resolveCnReturnReceiptStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($cn->status !== 'APPROVED' || ! $this->needsPhysicalReceipt($cn) || $cn->return_received_at !== null) {
            return null;
        }

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $cn->branch_id,
            actionLabel: 'Receive Returned Goods',
            requiredPermissions: ['inventory.receive_stock'],
            excludedUserIds: array_values(array_filter([$cn->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Warehouse'],
        );
    }

    public function resolveCnPostingStage(
        Tenant $tenant,
        CreditNote $cn,
        ?User $viewer,
    ): ?DocumentResponsibilityResult {
        if ($cn->status !== 'APPROVED') {
            return null;
        }

        if ($this->needsPhysicalReceipt($cn) && $cn->return_received_at === null) {
            return null;
        }

        $hasActiveAccountant = $this->roleDirectory->hasActiveAccountant($tenant->id, $cn->branch_id);
        $requiredPermissions = $hasActiveAccountant
            ? ['sales.verify_ar', 'finance.journal_create']
            : ['sales.verify_ar', 'finance.journal_create', 'approvals.approve_level1'];

        return $this->responsibilityResolver->resolve(
            tenant: $tenant,
            branchId: $cn->branch_id,
            actionLabel: 'Post Credit Note Reversal',
            requiredPermissions: $requiredPermissions,
            excludedUserIds: array_values(array_filter([$cn->created_by])),
            viewer: $viewer,
            isMutation: true,
            fallbackRoleLabels: ['Accountant', 'Finance'],
        );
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
}
