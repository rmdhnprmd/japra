import { CreateTransferWorkspace } from "@/components/erp/inventory/CreateTransferWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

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
