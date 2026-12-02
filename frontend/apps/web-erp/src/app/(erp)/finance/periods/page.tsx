import { PeriodsAndClaimsWorkspace } from "@/components/erp/finance/periods-claims/PeriodsAndClaimsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinancePeriodsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-periods" }}>
      <PeriodsAndClaimsWorkspace />
    </ErpRouteGuard>
  );
}

