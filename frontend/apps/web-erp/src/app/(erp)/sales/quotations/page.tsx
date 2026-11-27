import { QuotationsWorkspace } from "@/components/erp/sales/QuotationsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function SalesQuotationsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-quotations" }}>
      <QuotationsWorkspace />
    </ErpRouteGuard>
  );
}

