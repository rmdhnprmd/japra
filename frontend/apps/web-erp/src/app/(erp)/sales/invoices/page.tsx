import { InvoicesArWorkspace } from "@/components/erp/sales/invoices/InvoicesArWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesInvoicesPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-invoices" }}>
      <InvoicesArWorkspace />
    </ErpRouteGuard>
  );
}

