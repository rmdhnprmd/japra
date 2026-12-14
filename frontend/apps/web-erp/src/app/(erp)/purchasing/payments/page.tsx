import { ApPaymentsWorkspace } from "@/components/erp/purchasing/payments/ApPaymentsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingPaymentsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-payments",
      }}
    >
      <ApPaymentsWorkspace />
    </ErpRouteGuard>
  );
}
