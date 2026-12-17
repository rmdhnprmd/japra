<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\ChartOfAccount;
use App\Models\Product;
use App\Models\Project;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderLine;
use App\Models\Supplier;
use App\Services\Accounting\SystemCoaCatalog;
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
        ?string $headerProjectId = null,
    ): ?array {
        if ($headerProjectId !== null && $headerProjectId !== '') {
            if (! Project::query()->where('tenant_id', $tenantId)->where('id', $headerProjectId)->exists()) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PROJECT',
                    'message' => 'Selected project was not found in this tenant.',
                ];
            }
        }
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
        $projectIds = [];
        $coaCodes = [];
        foreach ($lines as $line) {
            if (! empty($line['purchase_order_line_id'])) {
                $poLineIds[] = (string) $line['purchase_order_line_id'];
            }
            if (! empty($line['product_id'])) {
                $productIds[] = (string) $line['product_id'];
            }
            if (! empty($line['project_id'])) {
                $projectIds[] = (string) $line['project_id'];
            }
            if (! empty($line['capex_asset_coa_code'])) {
                $coaCodes[] = strtoupper(trim((string) $line['capex_asset_coa_code']));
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

        $uniqueProjectIds = array_values(array_unique($projectIds));
        if ($uniqueProjectIds !== []) {
            $validProjectCount = Project::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('id', $uniqueProjectIds)
                ->count();

            if ($validProjectCount !== count($uniqueProjectIds)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_PROJECT',
                    'message' => 'One or more bill lines reference a project that does not belong to this tenant.',
                ];
            }
        }

        $uniqueCoaCodes = array_values(array_unique($coaCodes));
        if ($uniqueCoaCodes !== []) {
            $validCoaCodes = ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->whereIn('code', $uniqueCoaCodes)
                ->where('account_type', 'ASSET')
                ->pluck('code')
                ->map(static fn ($c): string => strtoupper((string) $c))
                ->all();

            foreach ($uniqueCoaCodes as $code) {
                if ($code !== SystemCoaCatalog::FIXED_ASSET && ! in_array($code, $validCoaCodes, true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CAPEX_COA',
                        'message' => "CapEx asset account code [{$code}] was not found as an ASSET account in Chart of Accounts.",
                    ];
                }
            }
        }

        return null;
    }
}
