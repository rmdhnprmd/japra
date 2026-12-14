import { RfqsWorkspace } from "@/components/erp/purchasing/rfqs/RfqsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingRfqsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-rfqs",
      }}
    >
      <RfqsWorkspace />
    </ErpRouteGuard>
  );
}
