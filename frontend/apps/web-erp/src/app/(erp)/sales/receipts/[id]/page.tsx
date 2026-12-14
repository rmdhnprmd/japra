import { CustomerReceiptDetailWorkspace } from "@/components/erp/sales/receipts/CustomerReceiptDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function CustomerReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "sales",
        subKey: "sales-receipts",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Customer Receipt...">
        <CustomerReceiptDetailWorkspace receiptId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
