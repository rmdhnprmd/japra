import { CreateSupplierBillWorkspace } from "@/components/erp/purchasing/CreateSupplierBillWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function CreateSupplierBillPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierBillWorkspace />
    </ErpRouteGuard>
  );
}
