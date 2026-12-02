import { OpnamesWorkspace } from "@/components/erp/inventory/opnames/OpnamesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryOpnamesPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-opnames" }}
    >
      <OpnamesWorkspace />
    </ErpRouteGuard>
  );
}
