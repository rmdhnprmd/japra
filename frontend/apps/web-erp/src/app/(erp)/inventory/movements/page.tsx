import { MovementsWorkspace } from "@/components/erp/inventory/movements/MovementsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryMovementsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-movements" }}
    >
      <MovementsWorkspace />
    </ErpRouteGuard>
  );
}
