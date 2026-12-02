import { FinancialReportsWorkspace } from "@/components/erp/finance/reports/FinancialReportsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceReportsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-reports" }}>
      <FinancialReportsWorkspace />
    </ErpRouteGuard>
  );
}

