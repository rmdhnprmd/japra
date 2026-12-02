import { SupplierBillsWorkspace } from "@/components/erp/purchasing/bills/SupplierBillsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingBillsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
    >
      <SupplierBillsWorkspace />
    </ErpRouteGuard>
  );
}
