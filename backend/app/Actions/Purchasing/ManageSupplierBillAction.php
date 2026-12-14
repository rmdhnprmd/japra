<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Manages Supplier Bill Drafts and handoff to Finance 3-Way Match Verification (PRD 21 §6).
 */
final class ManageSupplierBillAction
{
    /** @var list<string> */
    public const BILLABLE_PO_STATUSES = SupplierBillReferenceValidator::BILLABLE_PO_STATUSES;

    public function __construct(
        private readonly ManageSupplierBillDraftAction $draftAction,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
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
     * Updates metadata and/or line items of a DRAFT Supplier Bill.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SupplierBill $bill, array $data, ?string $ipAddress = null): array
    {
        return $this->draftAction->updateDraft($tenant, $actor, $bill, $data, $ipAddress);
    }

    /**
     * Cancels a DRAFT Supplier Bill so its bill number remains in the audit trail without entering AP verification.
     *
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, SupplierBill $bill, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $bill, $ipAddress): array {
            $lockedBill = SupplierBill::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($bill->id);

            if (! $lockedBill instanceof SupplierBill) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'BILL_NOT_FOUND',
                    'message' => 'Supplier bill not found.',
                ];
            }

            if ($lockedBill->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BILL_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT supplier bills can be cancelled.',
                ];
            }

            $lockedBill->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_CANCELLED',
                targetType: 'supplier_bill',
                targetId: $lockedBill->id,
                auditMetadata: ['bill_number' => $lockedBill->bill_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
    }

    /**
     * Submits a DRAFT bill to Accountant 3-Way Match Verification (PENDING_VERIFICATION).
     *
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function submitForVerification(Tenant $tenant, User $actor, SupplierBill $bill, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $bill, $ipAddress): array {
            $lockedBill = SupplierBill::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($bill->id);

            if (! $lockedBill instanceof SupplierBill) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'BILL_NOT_FOUND',
                    'message' => 'Supplier bill not found.',
                ];
            }

            if ($lockedBill->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'BILL_NOT_SUBMITTABLE',
                    'message' => 'Only DRAFT supplier bills can be submitted for Finance 3-Way Match verification.',
                ];
            }

            $lockedBill->forceFill([
                'status' => 'PENDING_VERIFICATION',
                'submitted_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_SUBMITTED_FOR_VERIFICATION',
                targetType: 'supplier_bill',
                targetId: $lockedBill->id,
                auditMetadata: ['bill_number' => $lockedBill->bill_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
    }
}
