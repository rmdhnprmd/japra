<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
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
 * Handles creation and draft updates of Supplier Bills.
 */
final class ManageSupplierBillDraftAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SupplierBillReferenceValidator $referenceValidator,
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
        $supplierId = (string) $data['supplier_id'];

        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $supplierId, $purchaseOrderId, $idempotencyKey, $ipAddress): array {
            $refError = $this->referenceValidator->validateReferences(
                tenantId: $tenant->id,
                branchId: $branch->id,
                supplierId: $supplierId,
                effectiveSupplierId: $supplierId,
                purchaseOrderId: $purchaseOrderId,
                validatePo: $purchaseOrderId !== null,
                lines: is_array($data['lines'] ?? null) ? $data['lines'] : null,
            );
            if ($refError !== null) {
                return $refError;
            }

            $bill = SupplierBill::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'purchase_order_id' => $purchaseOrderId,
                'supplier_id' => $supplierId,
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

            return ['ok' => true, 'bill' => $bill->load(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
        });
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
            $effectiveSupplierId = $supplierIdToCheck ?? (string) $lockedBill->supplier_id;
            $poKeyProvided = array_key_exists('purchase_order_id', $data);
            $effectivePoId = $poKeyProvided
                ? ($data['purchase_order_id'] !== null && $data['purchase_order_id'] !== '' ? (string) $data['purchase_order_id'] : null)
                : $lockedBill->purchase_order_id;
            $poChanged = $poKeyProvided && $effectivePoId !== $lockedBill->purchase_order_id;
            $linesToCheck = isset($data['lines']) && is_array($data['lines']) ? $data['lines'] : null;

            $refError = $this->referenceValidator->validateReferences(
                tenantId: $tenant->id,
                branchId: $lockedBill->branch_id,
                supplierId: $supplierIdToCheck,
                effectiveSupplierId: $effectiveSupplierId,
                purchaseOrderId: $effectivePoId,
                validatePo: $effectivePoId !== null,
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
            } elseif ($poChanged) {
                SupplierBillLine::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('supplier_bill_id', $lockedBill->id)
                    ->whereNotNull('purchase_order_line_id')
                    ->update(['purchase_order_line_id' => null]);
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
