import { CreateGrnWorkspace } from "@/components/erp/purchasing/CreateGrnWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function CreatePurchasingGrnPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
      requirePermissions={["purchasing.receive_grn", "inventory.receive_stock"]}
    >
      <CreateGrnWorkspace />
    </ErpRouteGuard>
  );
}
