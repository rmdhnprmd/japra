import { JournalsWorkspace } from "@/components/erp/finance/journals/JournalsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceJournalsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-journals" }}>
      <JournalsWorkspace />
    </ErpRouteGuard>
  );
}

