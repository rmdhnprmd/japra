import { QuotationDetailWorkspace } from "@/components/erp/sales/quotations/QuotationDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SalesQuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-quotations" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Sales Quotation...">
        <QuotationDetailWorkspace quotationId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
