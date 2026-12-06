import { AccountingPeriodDetailWorkspace } from "@/components/erp/finance/periods-claims/detail/AccountingPeriodDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinancePeriodDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-periods" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Accounting Period...">
        <AccountingPeriodDetailWorkspace periodId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
