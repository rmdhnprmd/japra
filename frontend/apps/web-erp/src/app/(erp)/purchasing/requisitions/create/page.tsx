import { CreateRequisitionWorkspace } from "@/components/erp/purchasing/requisitions/CreateRequisitionWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreatePurchasingRequisitionPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-requisitions",
      }}
    >
      <CreateRequisitionWorkspace />
    </ErpRouteGuard>
  );
}
