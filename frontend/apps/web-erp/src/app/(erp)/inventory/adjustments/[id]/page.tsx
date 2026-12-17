import { AdjustmentDetailWorkspace } from "@/components/erp/inventory/adjustments/AdjustmentDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function StockAdjustmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-adjustments",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Stock Adjustment...">
        <AdjustmentDetailWorkspace adjustmentId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
