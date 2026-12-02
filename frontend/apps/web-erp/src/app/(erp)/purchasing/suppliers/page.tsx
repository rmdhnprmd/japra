import { SuppliersWorkspace } from "@/components/erp/purchasing/suppliers/SuppliersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingSuppliersPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
    >
      <SuppliersWorkspace />
    </ErpRouteGuard>
  );
}
