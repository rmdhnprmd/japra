import { PurchaseOrdersWorkspace } from "@/components/erp/purchasing/PurchaseOrdersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function PurchasingOrdersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
    >
      <PurchaseOrdersWorkspace />
    </ErpRouteGuard>
  );
}
