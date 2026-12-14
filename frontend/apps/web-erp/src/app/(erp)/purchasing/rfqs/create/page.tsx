import { CreateRfqWorkspace } from "@/components/erp/purchasing/rfqs/CreateRfqWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreatePurchasingRfqPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-rfqs",
      }}
    >
      <CreateRfqWorkspace />
    </ErpRouteGuard>
  );
}
