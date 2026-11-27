import { FinancialReportsWorkspace } from "@/components/erp/finance/FinancialReportsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinanceReportsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-reports" }}>
      <FinancialReportsWorkspace />
    </ErpRouteGuard>
  );
}

