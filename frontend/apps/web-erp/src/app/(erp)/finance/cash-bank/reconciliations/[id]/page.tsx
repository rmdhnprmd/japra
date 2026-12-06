import { BankReconciliationDetailWorkspace } from "@/components/erp/finance/cash-bank/detail/BankReconciliationDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinanceBankReconciliationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-cash-bank" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Bank Reconciliation...">
        <BankReconciliationDetailWorkspace recId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
