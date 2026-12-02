import { SalesOrdersWorkspace } from "@/components/erp/sales/orders/SalesOrdersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesOrdersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-orders" }}>
      <SalesOrdersWorkspace />
    </ErpRouteGuard>
  );
}

