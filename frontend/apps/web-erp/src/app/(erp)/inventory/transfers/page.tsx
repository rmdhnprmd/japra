import { TransfersWorkspace } from "@/components/erp/inventory/TransfersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function InventoryTransfersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-transfers",
      }}
    >
      <TransfersWorkspace />
    </ErpRouteGuard>
  );
}
