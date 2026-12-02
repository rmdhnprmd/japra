import { CreateQuotationWorkspace } from "@/components/erp/sales/quotations/CreateQuotationWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateSalesQuotationPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-quotations" }}
      requireOperationalMutation
      requirePermissions={["sales.create_order"]}
    >
      <CreateQuotationWorkspace />
    </ErpRouteGuard>
  );
}
