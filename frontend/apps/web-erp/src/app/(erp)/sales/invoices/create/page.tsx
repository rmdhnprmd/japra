import { CreateSalesInvoiceWorkspace } from "@/components/erp/sales/invoices/CreateSalesInvoiceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateSalesInvoicePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "sales",
        subKey: "sales-invoices",
      }}
      requireOperationalMutation
      requirePermissions={["sales.create_invoice"]}
    >
      <CreateSalesInvoiceWorkspace />
    </ErpRouteGuard>
  );
}
