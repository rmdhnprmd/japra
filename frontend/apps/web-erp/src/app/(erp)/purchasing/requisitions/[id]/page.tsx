import { RequisitionDetailWorkspace } from "@/components/erp/purchasing/requisitions/RequisitionDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function PurchasingRequisitionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-requisitions",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Purchase Requisition...">
        <RequisitionDetailWorkspace prId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
