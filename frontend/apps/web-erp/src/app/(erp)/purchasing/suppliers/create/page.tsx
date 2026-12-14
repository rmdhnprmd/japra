import { CreateSupplierWorkspace } from "@/components/erp/purchasing/suppliers/CreateSupplierWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateSupplierPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
      requireOperationalMutation
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateSupplierWorkspace />
    </ErpRouteGuard>
  );
}
