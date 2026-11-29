import { CreatePurchaseOrderWorkspace } from "@/components/erp/purchasing/CreatePurchaseOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function CreatePurchaseOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreatePurchaseOrderWorkspace />
    </ErpRouteGuard>
  );
}
