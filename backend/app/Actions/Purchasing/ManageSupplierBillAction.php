<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Supplier Bill Drafts and handoff to Finance 3-Way Match Verification (PRD 21 §6).
 */
final class ManageSupplierBillAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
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
        $purchaseOrderId = isset($data['purchase_order_id']) && $data['purchase_order_id'] !== ''
            ? (string) $data['purchase_order_id']
            : null;

        $refError = $this->validateReferences(
            tenantId: $tenant->id,
            branchId: $branch->id,
            supplierId: (string) $data['supplier_id'],
            purchaseOrderId: $purchaseOrderId,
            validatePo: $purchaseOrderId !== null,
            lines: is_array($data['lines'] ?? null) ? $data['lines'] : null,
        );
        if ($refError !== null) {
            return $refError;
        }

        $bill = DB::transaction(function () use ($tenant, $branch, $actor, $data, $purchaseOrderId, $idempotencyKey, $ipAddress): SupplierBill {
            $bill = SupplierBill::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'purchase_order_id' => $purchaseOrderId,
                'supplier_id' => $data['supplier_id'],
                'bill_number' => $this->numberGenerator->next($tenant->id, 'supplier_bills', 'bill_number', 'BILL'),
                'vendor_invoice_no' => $this->normalizeOptionalString($data['vendor_invoice_no'] ?? null),
                'tax_invoice_no' => $this->normalizeOptionalString($data['tax_invoice_no'] ?? null),
                'attachment_key' => $this->normalizeOptionalString($data['attachment_key'] ?? null),
                'notes' => $this->normalizeOptionalString($data['notes'] ?? null),
                'status' => 'DRAFT',
                'total_amount' => '0.0000',
                'paid_amount' => '0.0000',
                'due_date' => $data['due_date'],
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $total = $this->replaceLines($tenant->id, $bill->id, $data['lines']);
            $bill->forceFill(['total_amount' => number_format($total, 4, '.', '')])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_CREATED',
                targetType: 'supplier_bill',
                targetId: $bill->id,
                auditMetadata: ['bill_number' => $bill->bill_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return $bill->load(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines']);
        });

        return ['ok' => true, 'bill' => $bill];
    }

    /**
     * Updates metadata and/or line items of a DRAFT Supplier Bill.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function updateDraft(Tenant $tenant, User $actor, SupplierBill $bill, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $bill, $data, $ipAddress): array {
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
                    'error' => 'BILL_NOT_EDITABLE',
                    'message' => 'Only DRAFT supplier bills can be modified.',
                ];
            }

            $supplierIdToCheck = array_key_exists('supplier_id', $data) ? (string) $data['supplier_id'] : null;
            $poKeyProvided = array_key_exists('purchase_order_id', $data);
            $effectivePoId = $poKeyProvided
                ? ($data['purchase_order_id'] !== null && $data['purchase_order_id'] !== '' ? (string) $data['purchase_order_id'] : null)
                : $lockedBill->purchase_order_id;
            $linesToCheck = isset($data['lines']) && is_array($data['lines']) ? $data['lines'] : null;

            $refError = $this->validateReferences(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                supplierId: $supplierIdToCheck,
                purchaseOrderId: $effectivePoId,
                validatePo: $poKeyProvided && $effectivePoId !== null,
                lines: $linesToCheck,
            );
            if ($refError !== null) {
                return $refError;
            }

            $updates = [];
            if (array_key_exists('supplier_id', $data)) {
                $updates['supplier_id'] = $data['supplier_id'];
            }
            if ($poKeyProvided) {
                $updates['purchase_order_id'] = $effectivePoId;
            }
            if (array_key_exists('vendor_invoice_no', $data)) {
                $updates['vendor_invoice_no'] = $this->normalizeOptionalString($data['vendor_invoice_no']);
            }
            if (array_key_exists('tax_invoice_no', $data)) {
                $updates['tax_invoice_no'] = $this->normalizeOptionalString($data['tax_invoice_no']);
            }
            if (array_key_exists('attachment_key', $data)) {
                $updates['attachment_key'] = $this->normalizeOptionalString($data['attachment_key']);
            }
            if (array_key_exists('due_date', $data)) {
                $updates['due_date'] = $data['due_date'];
            }
            if (array_key_exists('notes', $data)) {
                $updates['notes'] = $this->normalizeOptionalString($data['notes']);
            }
            if ($linesToCheck !== null) {
                $total = $this->replaceLines($tenant->id, $lockedBill->id, $linesToCheck);
                $updates['total_amount'] = number_format($total, 4, '.', '');
            }

            if ($updates !== []) {
                $lockedBill->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_UPDATED',
                targetType: 'supplier_bill',
                targetId: $lockedBill->id,
                auditMetadata: ['bill_number' => $lockedBill->bill_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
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

    /**
     * Validates tenant/branch ownership of Supplier, Purchase Order, PO lines, and Products before writing a bill.
     *
     * @param  array<int, array<string, mixed>>|null  $lines
     * @return array{ok: false, status: int, error: string, message: string}|null
     */
    private function validateReferences(
        string $tenantId,
        string $branchId,
        ?string $supplierId,
        ?string $purchaseOrderId,
        bool $validatePo,
        ?array $lines,
    ): ?array {
        if ($supplierId !== null) {
            $supplier = Supplier::query()
                ->where('tenant_id', $tenantId)
                ->find($supplierId);
            if (! $supplier instanceof Supplier) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'SUPPLIER_NOT_FOUND',
                    'message' => 'Selected supplier was not found or has been deleted.',
                ];
            }
        }

        if ($validatePo && $purchaseOrderId !== null) {
            $po = PurchaseOrder::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->find($purchaseOrderId);
            if (! $po instanceof PurchaseOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_FOUND',
                    'message' => 'Selected Purchase Order was not found in this branch.',
                ];
            }
        }

        if ($lines === null) {
            return null;
        }

        $poLineIds = [];
        $productIds = [];
        foreach ($lines as $line) {
            if (! empty($line['purchase_order_line_id'])) {
                $poLineIds[] = (string) $line['purchase_order_line_id'];
            }
            if (! empty($line['product_id'])) {
                $productIds[] = (string) $line['product_id'];
            }
        }

        $uniquePoLineIds = array_values(array_unique($poLineIds));
        if ($uniquePoLineIds !== []) {
            if ($purchaseOrderId === null) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PO_LINE',
                    'message' => 'Purchase Order line references require a linked Purchase Order.',
                ];
            }

            $validPoLineCount = PurchaseOrderLine::query()
                ->where('tenant_id', $tenantId)
                ->where('purchase_order_id', $purchaseOrderId)
                ->whereIn('id', $uniquePoLineIds)
                ->count();

            if ($validPoLineCount !== count($uniquePoLineIds)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PO_LINE',
                    'message' => 'One or more bill lines reference a Purchase Order line that does not belong to the selected Purchase Order.',
                ];
            }
        }

        $uniqueProductIds = array_values(array_unique($productIds));
        if ($uniqueProductIds !== []) {
            $validProductCount = Product::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $uniqueProductIds)
                ->count();

            if ($validProductCount !== count($uniqueProductIds)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PRODUCT_NOT_FOUND',
                    'message' => 'One or more bill lines reference a product that was not found.',
                ];
            }
        }

        return null;
    }

    /**
     * @param  array<int, array<string, mixed>>  $lines
     */
    private function replaceLines(string $tenantId, string $billId, array $lines): float
    {
        SupplierBillLine::query()
            ->where('tenant_id', $tenantId)
            ->where('supplier_bill_id', $billId)
            ->delete();

        $total = 0.0;
        foreach ($lines as $line) {
            $qty = round((float) $line['qty'], 4);
            $price = round((float) $line['unit_price'], 4);
            $taxRate = (float) ($line['tax_rate'] ?? 0.11);
            $lineTotal = round($qty * $price * (1 + $taxRate), 4);
            $total += $lineTotal;

            SupplierBillLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'supplier_bill_id' => $billId,
                'purchase_order_line_id' => $line['purchase_order_line_id'] ?? null,
                'product_id' => $line['product_id'] ?? null,
                'description' => trim((string) $line['description']),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($lineTotal, 4, '.', ''),
                'is_sample_data' => false,
            ]);
        }

        return round($total, 4);
    }

    private function normalizeOptionalString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }
}
