import { SalesOrderDetailWorkspace } from "@/components/erp/sales/orders/SalesOrderDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SalesOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-orders" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Sales Order...">
        <SalesOrderDetailWorkspace soId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
