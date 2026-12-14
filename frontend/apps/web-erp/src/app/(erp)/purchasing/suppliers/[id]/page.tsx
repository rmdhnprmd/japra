import { SupplierDetailWorkspace } from "@/components/erp/purchasing/suppliers/SupplierDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function PurchasingSupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-suppliers" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Supplier Details...">
        <SupplierDetailWorkspace supplierId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
