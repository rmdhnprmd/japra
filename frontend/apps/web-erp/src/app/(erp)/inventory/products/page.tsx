import { InventoryProductsWorkspace } from "@/components/erp/inventory/InventoryProductsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function InventoryProductsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}
    >
      <InventoryProductsWorkspace />
    </ErpRouteGuard>
  );
}
