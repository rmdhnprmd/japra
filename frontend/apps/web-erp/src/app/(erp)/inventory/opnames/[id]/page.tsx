import { OpnameDetailWorkspace } from "@/components/erp/inventory/opnames/OpnameDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function StockOpnameDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-opnames",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Stock Opname...">
        <OpnameDetailWorkspace opnameId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
