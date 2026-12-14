import { RequisitionsWorkspace } from "@/components/erp/purchasing/requisitions/RequisitionsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingRequisitionsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-requisitions",
      }}
    >
      <RequisitionsWorkspace />
    </ErpRouteGuard>
  );
}
