<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Supplier;
use Symfony\Component\HttpFoundation\Response;

/**
 * Validates tenant/branch ownership and status eligibility of Supplier Bill references.
 */
final class SupplierBillReferenceValidator
{
    /** @var list<string> */
    public const BILLABLE_PO_STATUSES = [
        'APPROVED',
        'PARTIALLY_RECEIVED',
        'FULLY_RECEIVED',
        'RECEIVED',
    ];

    /**
     * Validates tenant/branch ownership of Supplier, Purchase Order, PO lines, and Products before writing a bill.
     *
     * @param  array<int, array<string, mixed>>|null  $lines
     * @return array{ok: false, status: int, error: string, message: string}|null
     */
    public function validateReferences(
        string $tenantId,
        string $branchId,
        ?string $supplierId,
        string $effectiveSupplierId,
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

            if (! in_array($po->status, self::BILLABLE_PO_STATUSES, true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_NOT_BILLABLE',
                    'message' => "Purchase Order {$po->po_number} must be APPROVED or received before linking a Supplier Bill (current: {$po->status}).",
                ];
            }

            if ((string) $po->supplier_id !== $effectiveSupplierId) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'PO_SUPPLIER_MISMATCH',
                    'message' => "Selected supplier does not match Purchase Order {$po->po_number}.",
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
}
