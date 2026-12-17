<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Actions\Purchasing\ManagePurchaseRequisitionAction;
use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\BranchProductStock;
use App\Models\PurchaseRequisition;
use App\Models\Tenant;
use App\Models\User;
use Symfony\Component\HttpFoundation\Response;

/**
 * Converts selected low-stock items on the Reorder Workbench into a Draft Purchase Requisition.
 */
final class CreateDraftPrFromReorderAction
{
    public function __construct(
        private readonly ManagePurchaseRequisitionAction $managePr,
    ) {}

    /**
     * @param  array{
     *   priority?: ?string,
     *   needed_by_date?: ?string,
     *   notes?: ?string,
     *   items: list<array{product_id: string, qty: float|int|string, preferred_supplier_id?: ?string}>
     * }  $data
     * @return array{ok: true, requisition: PurchaseRequisition}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $items = $data['items'] ?? [];
        if ($items === []) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'REPLENISHMENT_ITEMS_REQUIRED',
                'message' => 'Select at least one SKU to generate a Draft Purchase Requisition.',
            ];
        }

        $productIds = array_values(array_unique(array_column($items, 'product_id')));
        $stocks = BranchProductStock::query()
            ->where('tenant_id', $tenant->id)
            ->where('branch_id', $branch->id)
            ->whereIn('product_id', $productIds)
            ->get()
            ->keyBy('product_id');

        $prLines = [];
        foreach ($items as $item) {
            $productId = (string) $item['product_id'];
            $qty = round((float) $item['qty'], 4);
            if ($qty <= 0.0) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVALID_REORDER_QTY',
                    'message' => 'Reorder quantity must be positive.',
                ];
            }

            $stock = $stocks->get($productId);
            $estPrice = $stock instanceof BranchProductStock ? round((float) $stock->avg_unit_cost, 4) : 0.0;

            $prLines[] = [
                'product_id' => $productId,
                'qty_requested' => $qty,
                'estimated_unit_price' => $estPrice,
                'preferred_supplier_id' => $item['preferred_supplier_id'] ?? null,
                'notes' => 'Auto-suggested from Inventory Reorder Workbench',
            ];
        }

        return $this->managePr->create($tenant, $branch, $actor, [
            'priority' => strtoupper((string) ($data['priority'] ?? 'HIGH')),
            'needed_by_date' => $data['needed_by_date'] ?? now()->addDays(7)->toDateString(),
            'department_or_cost_center' => 'Warehouse Replenishment',
            'justification' => 'Low stock below min_reorder_level on Inventory Reorder Workbench.',
            'notes' => $data['notes'] ?? 'Generated from Inventory Reorder Workbench.',
            'lines' => $prLines,
        ], $ipAddress);
    }
}
