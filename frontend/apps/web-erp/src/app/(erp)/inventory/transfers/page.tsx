import { TransfersWorkspace } from "@/components/erp/inventory/transfers/TransfersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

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
