import { CustomersWorkspace } from "@/components/erp/sales/CustomersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function SalesCustomersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-customers" }}>
      <CustomersWorkspace />
    </ErpRouteGuard>
  );
}

