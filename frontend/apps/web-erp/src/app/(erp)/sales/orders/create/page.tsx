import { CreateSalesOrderWorkspace } from "@/components/erp/sales/CreateSalesOrderWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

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
