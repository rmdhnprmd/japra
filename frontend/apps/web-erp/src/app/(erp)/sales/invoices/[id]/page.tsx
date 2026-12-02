import { SalesInvoiceDetailWorkspace } from "@/components/erp/sales/invoices/SalesInvoiceDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SalesInvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-invoices" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Sales Invoice...">
        <SalesInvoiceDetailWorkspace invoiceId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
