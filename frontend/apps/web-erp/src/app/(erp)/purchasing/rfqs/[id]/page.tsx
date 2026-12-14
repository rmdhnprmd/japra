import { RfqDetailWorkspace } from "@/components/erp/purchasing/rfqs/RfqDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function PurchasingRfqDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-rfqs",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading RFQ Comparison...">
        <RfqDetailWorkspace rfqId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
