import { CustomersWorkspace } from "@/components/erp/sales/customers/CustomersWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesCustomersPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-customers" }}>
      <CustomersWorkspace />
    </ErpRouteGuard>
  );
}

