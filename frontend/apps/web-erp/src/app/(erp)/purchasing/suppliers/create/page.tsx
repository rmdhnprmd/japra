import { CreateSupplierWorkspace } from "@/components/erp/purchasing/CreateSupplierWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function CreateSupplierPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierWorkspace />
    </ErpRouteGuard>
  );
}
