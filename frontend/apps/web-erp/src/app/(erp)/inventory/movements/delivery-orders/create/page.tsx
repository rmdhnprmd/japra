import { CreateDeliveryOrderWorkspace } from "@/components/erp/inventory/CreateDeliveryOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function CreateDeliveryOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-movements" }}
      requirePermissions={["inventory.dispatch_outbound"]}
      requireOperationalMutation
    >
      <CreateDeliveryOrderWorkspace />
    </ErpRouteGuard>
  );
}
