<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Coordinates Purchase Order lifecycle operations (drafts, submission, cancellation, and supplier sharing).
 */
final class ManagePurchaseOrderAction
{
    public const SHAREABLE_STATUSES = [
        'APPROVED',
        'PARTIALLY_RECEIVED',
        'FULLY_RECEIVED',
        'CLOSED',
    ];

    public function __construct(
        private readonly ManagePurchaseOrderDraftAction $draftAction,
        private readonly SharePurchaseOrderAction $shareAction,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): array {
        return $this->draftAction->create($tenant, $branch, $actor, $data, $idempotencyKey, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, PurchaseOrder $po, array $data, ?string $ipAddress = null): array
    {
        return $this->draftAction->updateDraft($tenant, $actor, $po, $data, $ipAddress);
    }

    /**
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $po, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT Purchase Orders can be cancelled.',
                ];
            }

            $lockedPo->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPo->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CANCELLED',
                targetType: 'purchase_order',
                targetId: $lockedPo->id,
                auditMetadata: ['po_number' => $lockedPo->po_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }

    /**
     * Closes an APPROVED, PARTIALLY_RECEIVED, or FULLY_RECEIVED Purchase Order when no further receipts are expected.
     *
     * @return array{ok: true, po: PurchaseOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function close(Tenant $tenant, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $po, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if (! in_array($lockedPo->status, ['APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_CLOSEABLE',
                    'message' => 'Only Approved, Partially Received, or Fully Received Purchase Orders can be closed.',
                ];
            }

            $lockedPo->forceFill(['status' => 'CLOSED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedPo->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_ORDER_CLOSED',
                targetType: 'purchase_order',
                targetId: $lockedPo->id,
                auditMetadata: ['po_number' => $lockedPo->po_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product'])];
        });
    }

    /**
     * @return array{ok: true, po: PurchaseOrder, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, PurchaseOrder $po, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $po, $ipAddress): array {
            $lockedPo = PurchaseOrder::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($po->id);

            if (! $lockedPo instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Purchase Order not found.',
                ];
            }

            if ($lockedPo->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_SUBMITTABLE',
                    'message' => 'Only DRAFT Purchase Orders can be submitted for approval.',
                ];
            }

            $lockedPo->load(['supplier', 'lines']);
            if ($lockedPo->lines->isEmpty()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_EMPTY_LINES',
                    'message' => 'Purchase Order requires at least one line item.',
                ];
            }

            $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'PO',
                'subject_id' => $lockedPo->id,
                'subject_reference' => $lockedPo->po_number,
                'subject_summary' => sprintf(
                    'PO %s to %s (%d items)',
                    $lockedPo->po_number,
                    $lockedPo->supplier?->name ?? 'Supplier',
                    $lockedPo->lines->count(),
                ),
                'amount' => round((float) $lockedPo->total_amount, 2),
            ], $ipAddress);

            if (! $approval['ok']) {
                return $approval;
            }

            $submitUpdates = [
                'status' => 'PENDING_APPROVAL',
                'submitted_at' => now(),
                ...DigitalSignaturePolicy::creatorSignatureStampUpdates(
                    actor: $actor,
                    createdBy: $lockedPo->created_by,
                    existingSignature: $lockedPo->creator_signature,
                ),
            ];
            $lockedPo->forceFill($submitUpdates)->save();

            return [
                'ok' => true,
                'po' => $lockedPo->fresh(['branch', 'supplier', 'creator', 'lines.product']),
                'approval_item' => $approval['item'],
            ];
        });
    }

    /**
     * @return array{ok: true, bytes: string, filename: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function generatePdf(Tenant $tenant, PurchaseOrder $po): array
    {
        return $this->shareAction->generatePdf($tenant, $po);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, po: PurchaseOrder, recipient_email: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function sendEmail(
        Tenant $tenant,
        User $actor,
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        return $this->shareAction->sendEmail($tenant, $actor, $po, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{
     *   ok: true,
     *   po: PurchaseOrder,
     *   signed_pdf_url: string,
     *   expires_at: string,
     *   whatsapp_url: ?string,
     *   message_text: string,
     *   recipient_phone: ?string,
     *   filename: string
     * }|array{ok: false, status: int, error: string, message: string}
     */
    public function createWhatsappLink(
        Tenant $tenant,
        User $actor,
        PurchaseOrder $po,
        array $data = [],
        ?string $ipAddress = null,
    ): array {
        return $this->shareAction->createWhatsappLink($tenant, $actor, $po, $data, $ipAddress);
    }
}
