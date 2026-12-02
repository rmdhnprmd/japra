import { SupplierBillDetailWorkspace } from "@/components/erp/purchasing/bills/SupplierBillDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SupplierBillDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-bills" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Supplier Bill...">
        <SupplierBillDetailWorkspace billId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
