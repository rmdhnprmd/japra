import { DeliveryOrderDetailWorkspace } from "@/components/erp/inventory/delivery-orders/DeliveryOrderDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function DeliveryOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-movements",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Delivery Order...">
        <DeliveryOrderDetailWorkspace deliveryOrderId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
