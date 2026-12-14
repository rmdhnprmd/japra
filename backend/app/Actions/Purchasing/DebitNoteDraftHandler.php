<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\GoodsReceivedNote;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Debit Note draft lifecycle: create, update, submit for approval, and cancel.
 */
final class DebitNoteDraftHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly DebitNoteSupport $dnSupport,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        if ($block = $this->sodEngine->strictTaCreateBlocked($tenant, $actor)) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $block];
        }

        $billId = ! empty($data['supplier_bill_id']) ? (string) $data['supplier_bill_id'] : null;
        $grnId = ! empty($data['goods_received_note_id']) ? (string) $data['goods_received_note_id'] : null;
        if ($refError = $this->validateReferences($tenant->id, $branch->id, (string) $data['supplier_id'], $billId, $grnId)) {
            return $refError;
        }

        $prepared = $this->dnSupport->prepareLines($tenant->id, (string) $data['return_type'], $data['lines'], $billId);
        if (! $prepared['ok']) {
            return $prepared;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $billId, $grnId, $prepared, $ipAddress): array {
            $lockedBill = $this->dnSupport->lockBill($tenant->id, $billId);
            if ($billId !== null) {
                if (! $this->dnSupport->isDebitableBill($lockedBill)) {
                    return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_NOT_DEBITABLE', 'Supplier Bill must be APPROVED, PARTIALLY_PAID, or PAID before creating a Debit Note.');
                }
                $remaining = $this->dnSupport->remainingDebitableBalance($tenant->id, $lockedBill);
                if ($prepared['total_amount'] > $remaining + 0.0001) {
                    return $this->dnSupport->exceedsBalanceError($prepared['total_amount'], $remaining);
                }
            }

            $dn = DebitNote::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'supplier_id' => (string) $data['supplier_id'],
                'supplier_bill_id' => $billId,
                'goods_received_note_id' => $grnId,
                'dn_number' => $this->numberGenerator->next($tenant->id, 'debit_notes', 'dn_number', 'DN'),
                'return_type' => (string) $data['return_type'],
                'reason' => trim((string) $data['reason']),
                'notes' => isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null,
                'status' => 'DRAFT',
                'subtotal' => number_format($prepared['subtotal'], 4, '.', ''),
                'tax_amount' => number_format($prepared['tax_amount'], 4, '.', ''),
                'total_amount' => number_format($prepared['total_amount'], 4, '.', ''),
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->dnSupport->syncLines($tenant->id, $dn, $prepared['rows'], replaceExisting: false);
            $this->auditLogger->logTenantEvent($tenant->id, $branch->id, $actor->id, 'DEBIT_NOTE_DRAFT_CREATED', null, 'debit_note', $dn->id, ['dn_number' => $dn->dn_number, 'return_type' => $dn->return_type, 'total_amount' => $prepared['total_amount']], $ipAddress);

            return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($dn)];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, DebitNote $dn, array $data, ?string $ipAddress = null): array
    {
        $billId = ! empty($data['supplier_bill_id']) ? (string) $data['supplier_bill_id'] : null;
        $grnId = ! empty($data['goods_received_note_id']) ? (string) $data['goods_received_note_id'] : null;
        if ($refError = $this->validateReferences($tenant->id, $dn->branch_id, (string) $data['supplier_id'], $billId, $grnId)) {
            return $refError;
        }

        $prepared = $this->dnSupport->prepareLines($tenant->id, (string) $data['return_type'], $data['lines'], $billId);
        if (! $prepared['ok']) {
            return $prepared;
        }

        return DB::transaction(function () use ($tenant, $actor, $dn, $data, $billId, $grnId, $prepared, $ipAddress): array {
            [$lockedBill, $lockedDn] = $this->lockBillBeforeDebitNote($tenant->id, $dn, $billId);
            if (! $lockedDn instanceof DebitNote) {
                return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'DN_NOT_FOUND', 'Debit Note not found.');
            }
            if ($lockedDn->status !== 'DRAFT') {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_EDITABLE', 'Only DRAFT Debit Notes can be edited.');
            }
            if ($billId !== null) {
                if (! $this->dnSupport->isDebitableBill($lockedBill)) {
                    return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_NOT_DEBITABLE', 'Supplier Bill must be APPROVED, PARTIALLY_PAID, or PAID before updating a Debit Note.');
                }
                $remaining = $this->dnSupport->remainingDebitableBalance($tenant->id, $lockedBill, $lockedDn->id);
                if ($prepared['total_amount'] > $remaining + 0.0001) {
                    return $this->dnSupport->exceedsBalanceError($prepared['total_amount'], $remaining);
                }
            }

            $notes = isset($data['notes']) ? trim((string) $data['notes']) : '';
            $lockedDn->forceFill([
                'supplier_id' => (string) $data['supplier_id'],
                'supplier_bill_id' => $billId,
                'goods_received_note_id' => $grnId,
                'return_type' => (string) $data['return_type'],
                'reason' => trim((string) $data['reason']),
                'notes' => $notes !== '' ? $notes : null,
                'subtotal' => number_format($prepared['subtotal'], 4, '.', ''),
                'tax_amount' => number_format($prepared['tax_amount'], 4, '.', ''),
                'total_amount' => number_format($prepared['total_amount'], 4, '.', ''),
            ])->save();

            $this->dnSupport->syncLines($tenant->id, $lockedDn, $prepared['rows'], replaceExisting: true);
            $this->auditLogger->logTenantEvent($tenant->id, $lockedDn->branch_id, $actor->id, 'DEBIT_NOTE_DRAFT_UPDATED', null, 'debit_note', $lockedDn->id, ['dn_number' => $lockedDn->dn_number, 'total_amount' => $prepared['total_amount']], $ipAddress);

            return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($lockedDn)];
        });
    }

    /** @return array{ok: true, debit_note: DebitNote, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    public function submit(Tenant $tenant, Branch $branch, User $actor, DebitNote $dn, ?string $ipAddress = null): array
    {
        if ($dn->status !== 'DRAFT') {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_SUBMITTABLE', 'Only DRAFT Debit Notes can be submitted for approval.');
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $dn, $ipAddress): array {
            [$lockedBill, $lockedDn] = $this->lockBillBeforeDebitNote($tenant->id, $dn, $dn->supplier_bill_id);
            if (! $lockedDn instanceof DebitNote || $lockedDn->status !== 'DRAFT') {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_SUBMITTABLE', 'Only DRAFT Debit Notes can be submitted for approval.');
            }
            if ($lockedDn->lines()->count() === 0) {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_EMPTY_LINES', 'Debit Note requires at least one line item.');
            }
            if ($lockedDn->supplier_bill_id !== null) {
                if (! $this->dnSupport->isDebitableBill($lockedBill)) {
                    return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'BILL_NOT_DEBITABLE', 'Supplier Bill must be APPROVED, PARTIALLY_PAID, or PAID before submitting a Debit Note.');
                }
                $remaining = $this->dnSupport->remainingDebitableBalance($tenant->id, $lockedBill, $lockedDn->id);
                $dnTotal = round((float) $lockedDn->total_amount, 4);
                if ($dnTotal > $remaining + 0.0001) {
                    return $this->dnSupport->exceedsBalanceError($dnTotal, $remaining);
                }
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'DEBIT_NOTE',
                'subject_id' => $lockedDn->id,
                'subject_reference' => $lockedDn->dn_number,
                'subject_summary' => "Debit Note {$lockedDn->dn_number}: {$lockedDn->reason}",
                'amount' => round((float) $lockedDn->total_amount, 2),
            ], $ipAddress);

            if (! $res['ok']) {
                return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
            }

            /** @var ApprovalItem $item */
            $item = $res['item'];
            $lockedDn->forceFill(['status' => 'PENDING_APPROVAL'])->save();

            return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($lockedDn), 'approval_item_id' => $item->id];
        });
    }

    /** @return array{ok: true, debit_note: DebitNote}|array{ok: false, status: int, error: string, message: string} */
    public function cancel(Tenant $tenant, User $actor, DebitNote $dn, ?string $reason = null, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $dn, $reason, $ipAddress): array {
            $lockedDn = DebitNote::query()->where('tenant_id', $tenant->id)->lockForUpdate()->find($dn->id);
            if (! $lockedDn instanceof DebitNote) {
                return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'DN_NOT_FOUND', 'Debit Note not found.');
            }
            if ($lockedDn->status !== 'DRAFT') {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DN_NOT_CANCELLABLE', 'Only DRAFT Debit Notes can be cancelled.');
            }

            $cleanReason = $reason !== null && trim($reason) !== '' ? trim($reason) : null;
            $lockedDn->forceFill([
                'status' => 'CANCELLED',
                'cancelled_by' => $actor->id,
                'cancelled_at' => now(),
                'cancellation_reason' => $cleanReason,
            ])->save();

            $this->auditLogger->logTenantEvent($tenant->id, $lockedDn->branch_id, $actor->id, 'DEBIT_NOTE_CANCELLED', null, 'debit_note', $lockedDn->id, ['dn_number' => $lockedDn->dn_number, 'reason' => $cleanReason], $ipAddress);

            return ['ok' => true, 'debit_note' => $this->dnSupport->freshDebitNote($lockedDn)];
        });
    }

    /** @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    private function validateReferences(string $tenantId, string $branchId, string $supplierId, ?string $billId, ?string $grnId): ?array
    {
        $supplier = Supplier::query()->where('tenant_id', $tenantId)->find($supplierId);
        if (! $supplier instanceof Supplier) {
            return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'SUPPLIER_NOT_FOUND', 'Supplier not found or deleted.');
        }

        if ($billId !== null) {
            $bill = SupplierBill::query()->where('tenant_id', $tenantId)->find($billId);
            if (! $bill instanceof SupplierBill) {
                return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'BILL_NOT_FOUND', 'Supplier Bill not found.');
            }
            if ($bill->branch_id !== $branchId) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branchId, $bill->branch_id)];
            }
            if ($bill->supplier_id !== $supplierId) {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'SUPPLIER_MISMATCH', 'Supplier Bill belongs to a different supplier.');
            }
        }

        if ($grnId !== null) {
            $grn = GoodsReceivedNote::query()->with('purchaseOrder:id,supplier_id')->where('tenant_id', $tenantId)->find($grnId);
            if (! $grn instanceof GoodsReceivedNote) {
                return $this->dnSupport->fail(Response::HTTP_NOT_FOUND, 'GRN_NOT_FOUND', 'Goods Received Note not found.');
            }
            if ($grn->branch_id !== $branchId) {
                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branchId, $grn->branch_id)];
            }
            if ($grn->status !== 'POSTED') {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'GRN_NOT_POSTED', 'Referenced GRN must be POSTED.');
            }
            if ($grn->purchaseOrder !== null && $grn->purchaseOrder->supplier_id !== $supplierId) {
                return $this->dnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'SUPPLIER_MISMATCH', 'Referenced GRN belongs to a different supplier.');
            }
        }

        return null;
    }

    /** @return array{0: ?SupplierBill, 1: ?DebitNote} */
    private function lockBillBeforeDebitNote(string $tenantId, DebitNote $dn, ?string $billId): array
    {
        $lockedBill = $this->dnSupport->lockBill($tenantId, $billId ?? $dn->supplier_bill_id);
        $lockedDn = DebitNote::query()->where('tenant_id', $tenantId)->lockForUpdate()->find($dn->id);
        if ($lockedDn instanceof DebitNote && $lockedDn->supplier_bill_id !== null && ! $lockedBill instanceof SupplierBill) {
            $lockedBill = $this->dnSupport->lockBill($tenantId, $lockedDn->supplier_bill_id);
        }

        return [$lockedBill, $lockedDn];
    }
}
