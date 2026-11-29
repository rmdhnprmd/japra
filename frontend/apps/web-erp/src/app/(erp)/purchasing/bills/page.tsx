import { SupplierBillsWorkspace } from "@/components/erp/purchasing/SupplierBillsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function PurchasingBillsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
    >
      <SupplierBillsWorkspace />
    </ErpRouteGuard>
  );
}
