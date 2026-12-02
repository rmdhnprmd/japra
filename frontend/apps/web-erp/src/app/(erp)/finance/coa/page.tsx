import { CoaAndOpeningBalanceWorkspace } from "@/components/erp/finance/coa/CoaAndOpeningBalanceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceCoaPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-coa" }}>
      <CoaAndOpeningBalanceWorkspace />
    </ErpRouteGuard>
  );
}

