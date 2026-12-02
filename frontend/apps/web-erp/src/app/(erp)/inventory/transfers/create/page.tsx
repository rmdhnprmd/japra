import { CreateTransferWorkspace } from "@/components/erp/inventory/transfers/CreateTransferWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateInventoryTransferPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-transfers",
      }}
      requirePermissions={["inventory.branch_transfer"]}
      requireOperationalMutation
    >
      <CreateTransferWorkspace />
    </ErpRouteGuard>
  );
}
