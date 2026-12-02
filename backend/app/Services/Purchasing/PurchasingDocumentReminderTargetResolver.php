<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentReminderTarget;
use App\Services\Shared\Documents\DocumentReminderTargetResolverInterface;
use App\Services\Shared\Documents\DocumentReminderTargetResult;
use Symfony\Component\HttpFoundation\Response;

/**
 * Purchasing module target resolver for POST /api/v1/documents/reminders.
 * Enforces view-level/oversight authorization (allowing Tenant Admins in Strict View-Only mode)
 * and canonical document+stage cooldown keying.
 */
final class PurchasingDocumentReminderTargetResolver implements DocumentReminderTargetResolverInterface
{
    /** @var list<string> */
    private const SUPPORTED_TYPES = ['PURCHASE_ORDER', 'SUPPLIER_BILL'];

    /** @var list<string> */
    private const VIEW_PERMISSIONS = [
        'purchasing.view',
        'purchasing.create_po',
        'purchasing.receive_grn',
        'purchasing.verify_3way',
        'purchasing.pay_bill',
        'finance.view',
        'finance.pay_disbursement',
    ];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PurchasingStageResponsibilityResolver $stageResolver,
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

        if ($type === 'PURCHASE_ORDER') {
            return $this->resolveForPurchaseOrder($tenant, $actor, $documentId, $stage);
        }

        if ($type === 'SUPPLIER_BILL') {
            return $this->resolveForSupplierBill($tenant, $actor, $documentId, $stage);
        }

        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'UNSUPPORTED_DOCUMENT_TYPE',
            'Unsupported document type for reminder.',
        );
    }

    private function resolveForPurchaseOrder(
        Tenant $tenant,
        User $actor,
        string $poId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $po = PurchaseOrder::query()
            ->with(['lines:id,purchase_order_id,ordered_qty,received_qty', 'grns:id,purchase_order_id,status', 'supplierBills'])
            ->where('tenant_id', $tenant->id)
            ->find($poId);

        if (! $po instanceof PurchaseOrder) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_NOT_FOUND,
                'DOCUMENT_NOT_FOUND',
                'Purchase Order was not found.',
            );
        }

        $authError = $this->authorizeOversight($tenant, $actor, $po->branch_id);
        if ($authError !== null) {
            return $authError;
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$po->id]);

        if ($stageKey === 'po') {
            $responsibility = $this->stageResolver->resolvePoStage($tenant, $po, $actor, $activeApprovals);
            if ($responsibility === null) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'This Purchase Order stage is no longer awaiting action.',
                );
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'PURCHASE_ORDER',
                documentId: $po->id,
                documentNumber: $po->po_number,
                stageKey: 'po',
                actionLabel: $responsibility->actionLabel,
                branchId: $po->branch_id,
                actionUrl: '/purchasing/orders/'.$po->id,
                responsibility: $responsibility,
            ));
        }

        if ($stageKey === 'grn') {
            $grnStatus = $this->computeGrnStageStatus($po);
            $responsibility = $this->stageResolver->resolveGrnStage($tenant, $po, $grnStatus, $actor);
            if ($responsibility === null) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'Goods receiving is not currently awaiting action for this Purchase Order.',
                );
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: 'PURCHASE_ORDER',
                documentId: $po->id,
                documentNumber: $po->po_number,
                stageKey: 'grn',
                actionLabel: $responsibility->actionLabel,
                branchId: $po->branch_id,
                actionUrl: '/purchasing/orders/'.$po->id,
                responsibility: $responsibility,
            ));
        }

        if ($stageKey === 'bill') {
            $activeBills = $po->supplierBills->filter(
                static fn (SupplierBill $b): bool => ! in_array($b->status, ['CANCELLED', 'REJECTED'], true),
            );
            $payableBills = $activeBills->filter(
                static fn (SupplierBill $b): bool => in_array($b->status, ['APPROVED', 'PARTIALLY_PAID', 'PAID'], true),
            );
            $poFullyReceived = in_array($po->status, ['FULLY_RECEIVED', 'RECEIVED', 'CLOSED'], true);
            $billStageStatus = $activeBills->isEmpty()
                ? 'pending'
                : ((! $poFullyReceived || ((float) $payableBills->sum('total_amount') + 0.01) < (float) $po->total_amount) ? 'partial' : 'completed');

            $resolved = $this->stageResolver->resolveBillStage($tenant, $po, null, $billStageStatus, $actor, $activeApprovals);
            if ($resolved === null) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'Supplier billing is not currently awaiting creation for this Purchase Order.',
                );
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: $resolved['document_type'],
                documentId: $resolved['document_id'],
                documentNumber: $resolved['document_number'],
                stageKey: 'bill',
                actionLabel: $resolved['responsibility']->actionLabel,
                branchId: $po->branch_id,
                actionUrl: $resolved['action_url'],
                responsibility: $resolved['responsibility'],
            ));
        }

        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'INVALID_STAGE_KEY',
            'Invalid stage key for Purchase Order reminder.',
        );
    }

    private function resolveForSupplierBill(
        Tenant $tenant,
        User $actor,
        string $billId,
        string $stageKey,
    ): DocumentReminderTargetResult {
        $bill = SupplierBill::query()
            ->where('tenant_id', $tenant->id)
            ->find($billId);

        if (! $bill instanceof SupplierBill) {
            return DocumentReminderTargetResult::failure(
                Response::HTTP_NOT_FOUND,
                'DOCUMENT_NOT_FOUND',
                'Supplier Bill was not found.',
            );
        }

        $authError = $this->authorizeOversight($tenant, $actor, $bill->branch_id);
        if ($authError !== null) {
            return $authError;
        }

        $activeApprovals = $this->stageResolver->loadActiveApprovals($tenant->id, [$bill->id]);

        if ($stageKey === 'bill') {
            $resolved = $this->stageResolver->resolveBillStage($tenant, null, $bill, 'active', $actor, $activeApprovals);
            if ($resolved === null) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'This Supplier Bill is no longer awaiting submission, verification, or approval.',
                );
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: $resolved['document_type'],
                documentId: $resolved['document_id'],
                documentNumber: $resolved['document_number'],
                stageKey: 'bill',
                actionLabel: $resolved['responsibility']->actionLabel,
                branchId: $bill->branch_id,
                actionUrl: $resolved['action_url'],
                responsibility: $resolved['responsibility'],
            ));
        }

        if ($stageKey === 'payment') {
            if (! in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'This Supplier Bill is not currently awaiting payment settlement.',
                );
            }

            $resolved = $this->stageResolver->resolvePaymentStage($tenant, $bill, $actor, $activeApprovals);
            if ($resolved === null) {
                return DocumentReminderTargetResult::failure(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'STAGE_NOT_ACTIONABLE',
                    'This Supplier Bill has no remaining payable balance.',
                );
            }

            return DocumentReminderTargetResult::ok(new DocumentReminderTarget(
                documentType: $resolved['document_type'],
                documentId: $resolved['document_id'],
                documentNumber: $resolved['document_number'],
                stageKey: 'payment',
                actionLabel: $resolved['responsibility']->actionLabel,
                branchId: $bill->branch_id,
                actionUrl: $resolved['action_url'],
                responsibility: $resolved['responsibility'],
            ));
        }

        return DocumentReminderTargetResult::failure(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'INVALID_STAGE_KEY',
            'Invalid stage key for Supplier Bill reminder.',
        );
    }

    /**
     * Reminder is oversight/follow-up (isMutation: false), so Tenant Admins / Co-Admins
     * are allowed even in Strict View-Only mode, while branch-scoped users must belong to the branch.
     */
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

    private function computeGrnStageStatus(PurchaseOrder $po): string
    {
        $postedGrns = $po->grns->filter(static fn ($g): bool => $g->status === 'POSTED');
        $reversedGrns = $po->grns->filter(static fn ($g): bool => $g->status === 'REVERSED');
        $orderedQty = (float) $po->lines->sum('ordered_qty');
        $receivedQty = (float) $po->lines->sum('received_qty');
        $remainingQty = max(0.0, round($orderedQty - $receivedQty, 4));
        $isFullyReceived = ($orderedQty > 0 && $remainingQty <= 0.0001)
            || (in_array($po->status, ['FULLY_RECEIVED', 'RECEIVED', 'CLOSED'], true) && $postedGrns->isNotEmpty());

        if ($postedGrns->isNotEmpty() && $isFullyReceived) {
            return 'completed';
        }

        if ($postedGrns->isNotEmpty()) {
            return 'partial';
        }

        if ($reversedGrns->isNotEmpty()) {
            return 'warning';
        }

        return 'pending';
    }
}
