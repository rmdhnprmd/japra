<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Product;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRfq;
use App\Models\PurchaseRfqLine;
use App\Models\PurchaseRfqVendor;
use App\Models\Supplier;
use App\Services\Sod\SodRuleEngine;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared validation and line/vendor persistence helper for Purchase RFQ draft mutations.
 */
final class PurchaseRfqSupport
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
    ) {}

    /** @return array{ok: true, requisition: ?PurchaseRequisition}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string} */
    public function validateRequisitionLink(string $tenantId, string $branchId, ?string $prId): array
    {
        if ($prId === null) {
            return ['ok' => true, 'requisition' => null];
        }
        $pr = PurchaseRequisition::query()->with('lines')->where('tenant_id', $tenantId)->find($prId);
        if (! $pr instanceof PurchaseRequisition) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'PR_NOT_FOUND', 'message' => 'Referenced Purchase Requisition not found.'];
        }
        if ($pr->branch_id !== $branchId) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branchId, $pr->branch_id)];
        }
        if ($pr->status !== 'APPROVED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PR_NOT_APPROVED', 'message' => 'Only APPROVED Purchase Requisitions can be linked to an RFQ.'];
        }

        return ['ok' => true, 'requisition' => $pr];
    }

    /** @return list<array<string, mixed>> */
    public function linesFromRequisition(PurchaseRequisition $pr): array
    {
        return $pr->lines->map(static fn ($line): array => [
            'product_id' => $line->product_id,
            'qty_requested' => (float) $line->qty_requested,
            'target_unit_price' => (float) $line->estimated_unit_price > 0 ? (float) $line->estimated_unit_price : null,
            'notes' => $line->notes,
        ])->values()->all();
    }

    /**
     * @param  list<array<string, mixed>>  $lines
     * @return array{ok: true, rows: list<array<string, mixed>>}|array{ok: false, status: int, error: string, message: string}
     */
    public function validateLines(string $tenantId, array $lines): array
    {
        $productIds = array_values(array_unique(array_map(static fn (array $l): string => (string) $l['product_id'], $lines)));
        if (Product::query()->where('tenant_id', $tenantId)->whereIn('id', $productIds)->count() !== count($productIds)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'PRODUCT_NOT_FOUND', 'message' => 'One or more RFQ lines reference an unknown product.'];
        }

        $rows = [];
        foreach ($lines as $line) {
            $target = isset($line['target_unit_price']) && $line['target_unit_price'] !== '' ? number_format((float) $line['target_unit_price'], 4, '.', '') : null;
            $rows[] = [
                'product_id' => (string) $line['product_id'],
                'qty_requested' => number_format(round((float) $line['qty_requested'], 4), 4, '.', ''),
                'target_unit_price' => $target,
                'notes' => $this->cleanNullable($line['notes'] ?? null),
            ];
        }

        return ['ok' => true, 'rows' => $rows];
    }

    /**
     * @param  list<string>  $supplierIds
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    public function validateSuppliers(string $tenantId, array $supplierIds): ?array
    {
        if ($supplierIds === []) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_VENDORS_REQUIRED', 'message' => 'RFQ requires at least one invited supplier.'];
        }
        if (Supplier::query()->where('tenant_id', $tenantId)->whereIn('id', $supplierIds)->count() !== count($supplierIds)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'SUPPLIER_NOT_FOUND', 'message' => 'One or more invited suppliers were not found or deleted.'];
        }

        return null;
    }

    /** @param list<array<string, mixed>> $rows */
    public function syncLines(string $tenantId, string $rfqId, array $rows, bool $replaceExisting): void
    {
        if ($replaceExisting) {
            PurchaseRfqLine::query()->where('tenant_id', $tenantId)->where('purchase_rfq_id', $rfqId)->delete();
        }
        foreach ($rows as $row) {
            PurchaseRfqLine::create(['id' => Uuid::v7()->toRfc4122(), 'tenant_id' => $tenantId, 'purchase_rfq_id' => $rfqId, ...$row]);
        }
    }

    /** @param list<string> $supplierIds */
    public function syncVendors(string $tenantId, string $rfqId, array $supplierIds, bool $replaceExisting): void
    {
        if ($replaceExisting) {
            PurchaseRfqVendor::query()->where('tenant_id', $tenantId)->where('purchase_rfq_id', $rfqId)->delete();
        }
        foreach ($supplierIds as $supplierId) {
            PurchaseRfqVendor::create(['id' => Uuid::v7()->toRfc4122(), 'tenant_id' => $tenantId, 'purchase_rfq_id' => $rfqId, 'supplier_id' => $supplierId, 'quote_status' => 'INVITED']);
        }
    }

    public function freshRfq(PurchaseRfq $rfq): PurchaseRfq
    {
        return $rfq->fresh(['branch', 'purchaseRequisition', 'creator', 'awardedSupplier', 'awardedPurchaseOrder', 'awardedBy', 'lines.product', 'vendors.supplier', 'vendors.lineQuotes']);
    }

    public function cleanNullable(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }
}
