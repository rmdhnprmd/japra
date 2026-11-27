import { CoaAndOpeningBalanceWorkspace } from "@/components/erp/finance/CoaAndOpeningBalanceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinanceCoaPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-coa" }}>
      <CoaAndOpeningBalanceWorkspace />
    </ErpRouteGuard>
  );
}

