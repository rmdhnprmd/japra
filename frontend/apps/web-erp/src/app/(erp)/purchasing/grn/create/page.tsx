import { CreateGrnWorkspace } from "@/components/erp/purchasing/grn/CreateGrnWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreatePurchasingGrnPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
      requireOperationalMutation
      requirePermissions={["purchasing.receive_grn", "inventory.receive_stock"]}
    >
      <CreateGrnWorkspace />
    </ErpRouteGuard>
  );
}
