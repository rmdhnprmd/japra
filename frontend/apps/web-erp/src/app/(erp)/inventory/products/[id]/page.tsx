import { ProductDetailWorkspace } from "@/components/erp/inventory/products/ProductDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function InventoryProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Product Details...">
        <ProductDetailWorkspace productId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
