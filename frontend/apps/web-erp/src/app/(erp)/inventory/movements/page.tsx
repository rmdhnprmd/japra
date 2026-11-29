import { MovementsWorkspace } from "@/components/erp/inventory/MovementsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function InventoryMovementsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-movements" }}
    >
      <MovementsWorkspace />
    </ErpRouteGuard>
  );
}
