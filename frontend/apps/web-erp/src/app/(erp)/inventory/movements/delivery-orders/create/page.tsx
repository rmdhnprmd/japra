import { CreateDeliveryOrderWorkspace } from "@/components/erp/inventory/delivery-orders/CreateDeliveryOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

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
