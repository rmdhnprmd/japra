import { PurchaseOrdersWorkspace } from "@/components/erp/purchasing/orders/PurchaseOrdersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingOrdersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
    >
      <PurchaseOrdersWorkspace />
    </ErpRouteGuard>
  );
}
