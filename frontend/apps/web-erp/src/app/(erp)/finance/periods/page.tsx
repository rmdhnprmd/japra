import { PeriodsAndClaimsWorkspace } from "@/components/erp/finance/PeriodsAndClaimsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinancePeriodsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-periods" }}>
      <PeriodsAndClaimsWorkspace />
    </ErpRouteGuard>
  );
}

