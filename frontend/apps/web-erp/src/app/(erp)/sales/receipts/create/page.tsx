import { CreateCustomerReceiptWorkspace } from "@/components/erp/sales/receipts/CreateCustomerReceiptWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateCustomerReceiptPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "sales",
        subKey: "sales-receipts",
      }}
      requireOperationalMutation
      requirePermissions={["sales.verify_ar"]}
    >
      <CreateCustomerReceiptWorkspace />
    </ErpRouteGuard>
  );
}
