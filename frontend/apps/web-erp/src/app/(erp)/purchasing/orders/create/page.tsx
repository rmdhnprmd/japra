import { CreatePurchaseOrderWorkspace } from "@/components/erp/purchasing/orders/CreatePurchaseOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreatePurchaseOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
      requireOperationalMutation
      requirePermissions={["purchasing.create_po"]}
    >
      <CreatePurchaseOrderWorkspace />
    </ErpRouteGuard>
  );
}
