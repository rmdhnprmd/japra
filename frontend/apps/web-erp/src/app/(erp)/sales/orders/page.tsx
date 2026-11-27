import { SalesOrdersWorkspace } from "@/components/erp/sales/SalesOrdersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function SalesOrdersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-orders" }}>
      <SalesOrdersWorkspace />
    </ErpRouteGuard>
  );
}

