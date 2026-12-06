import { TaxAmendmentDetailWorkspace } from "@/components/erp/finance/periods-claims/detail/TaxAmendmentDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function FinanceTaxAmendmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-periods" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Tax Amendment...">
        <TaxAmendmentDetailWorkspace recordId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
