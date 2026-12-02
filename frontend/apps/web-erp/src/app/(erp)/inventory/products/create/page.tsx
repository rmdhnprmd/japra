import { CreateProductWorkspace } from "@/components/erp/inventory/products/CreateProductWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateInventoryProductPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "inventory", subKey: "inventory-products" }}
      requirePermissions={["inventory.manage_products"]}
      requireOperationalMutation
    >
      <CreateProductWorkspace />
    </ErpRouteGuard>
  );
}
