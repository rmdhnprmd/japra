import { GrnDetailWorkspace } from "@/components/erp/purchasing/grn/GrnDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function GrnDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Goods Received Note...">
        <GrnDetailWorkspace grnId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
