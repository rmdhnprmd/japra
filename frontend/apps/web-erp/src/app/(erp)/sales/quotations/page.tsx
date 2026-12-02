import { QuotationsWorkspace } from "@/components/erp/sales/quotations/QuotationsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesQuotationsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-quotations" }}>
      <QuotationsWorkspace />
    </ErpRouteGuard>
  );
}

