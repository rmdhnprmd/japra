import { ApBillDetailWorkspace } from "@/components/erp/finance/ap/detail/ApBillDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinanceApBillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-ap" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading AP Bill...">
        <ApBillDetailWorkspace billId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
