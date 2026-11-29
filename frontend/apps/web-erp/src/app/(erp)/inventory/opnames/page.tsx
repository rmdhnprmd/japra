import { OpnamesWorkspace } from "@/components/erp/inventory/OpnamesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function InventoryOpnamesPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-opnames" }}
    >
      <OpnamesWorkspace />
    </ErpRouteGuard>
  );
}
