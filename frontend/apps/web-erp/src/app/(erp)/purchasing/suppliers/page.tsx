import { SuppliersWorkspace } from "@/components/erp/purchasing/SuppliersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function PurchasingSuppliersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
    >
      <SuppliersWorkspace />
    </ErpRouteGuard>
  );
}
