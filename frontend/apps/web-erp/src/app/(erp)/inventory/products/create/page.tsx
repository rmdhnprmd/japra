import { CreateProductWorkspace } from "@/components/erp/inventory/CreateProductWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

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
