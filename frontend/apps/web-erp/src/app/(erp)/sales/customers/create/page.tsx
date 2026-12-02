import { CreateCustomerWorkspace } from "@/components/erp/sales/customers/CreateCustomerWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateCustomerPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "sales",
        subKey: "sales-customers",
      }}
      requireOperationalMutation
      requirePermissions={["sales.create_order"]}
    >
      <CreateCustomerWorkspace />
    </ErpRouteGuard>
  );
}
