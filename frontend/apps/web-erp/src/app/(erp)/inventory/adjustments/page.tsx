import { AdjustmentsWorkspace } from "@/components/erp/inventory/adjustments/AdjustmentsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryAdjustmentsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-adjustments",
      }}
    >
      <AdjustmentsWorkspace />
    </ErpRouteGuard>
  );
}
