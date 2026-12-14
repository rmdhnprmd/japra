import { CreateSupplierBillWorkspace } from "@/components/erp/purchasing/bills/CreateSupplierBillWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateSupplierBillPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
      requireOperationalMutation
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierBillWorkspace />
    </ErpRouteGuard>
  );
}
