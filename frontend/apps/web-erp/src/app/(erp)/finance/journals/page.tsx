import { JournalsWorkspace } from "@/components/erp/finance/JournalsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinanceJournalsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-journals" }}>
      <JournalsWorkspace />
    </ErpRouteGuard>
  );
}

