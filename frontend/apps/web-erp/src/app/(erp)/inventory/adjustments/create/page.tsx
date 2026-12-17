import { CreateAdjustmentWorkspace } from "@/components/erp/inventory/adjustments/CreateAdjustmentWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateStockAdjustmentPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-adjustments",
      }}
      requirePermissions={["inventory.stock_opname", "inventory.manage_products"]}
      requireOperationalMutation
    >
      <CreateAdjustmentWorkspace />
    </ErpRouteGuard>
  );
}
