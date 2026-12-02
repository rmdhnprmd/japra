import { InventoryProductsWorkspace } from "@/components/erp/inventory/products/InventoryProductsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryProductsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}
    >
      <InventoryProductsWorkspace />
    </ErpRouteGuard>
  );
}
