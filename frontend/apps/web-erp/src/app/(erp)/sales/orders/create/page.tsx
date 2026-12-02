import { CreateSalesOrderWorkspace } from "@/components/erp/sales/orders/CreateSalesOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateSalesOrderPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-orders" }}
      requireOperationalMutation
      requirePermissions={["sales.create_order"]}
    >
      <CreateSalesOrderWorkspace />
    </ErpRouteGuard>
  );
}
