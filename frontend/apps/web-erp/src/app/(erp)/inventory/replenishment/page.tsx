import { ReplenishmentWorkspace } from "@/components/erp/inventory/replenishment/ReplenishmentWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryReplenishmentPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-replenishment",
      }}
    >
      <ReplenishmentWorkspace />
    </ErpRouteGuard>
  );
}
