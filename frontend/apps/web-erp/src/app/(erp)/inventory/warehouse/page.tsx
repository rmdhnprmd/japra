import { WarehouseAdvancedWorkspace } from "@/components/erp/inventory/warehouse/WarehouseAdvancedWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryWarehousePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-warehouse",
      }}
    >
      <WarehouseAdvancedWorkspace />
    </ErpRouteGuard>
  );
}
