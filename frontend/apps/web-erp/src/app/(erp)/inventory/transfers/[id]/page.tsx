import { TransferDetailWorkspace } from "@/components/erp/inventory/transfers/TransferDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function BranchTransferDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-transfers",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Branch Transfer...">
        <TransferDetailWorkspace transferId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
