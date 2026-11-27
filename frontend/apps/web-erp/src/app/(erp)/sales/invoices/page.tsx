import { InvoicesArWorkspace } from "@/components/erp/sales/InvoicesArWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function SalesInvoicesPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-invoices" }}>
      <InvoicesArWorkspace />
    </ErpRouteGuard>
  );
}

