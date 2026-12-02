import { PurchaseOrderDetailWorkspace } from "@/components/erp/purchasing/orders/PurchaseOrderDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function PurchaseOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-orders" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Purchase Order...">
        <PurchaseOrderDetailWorkspace poId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
