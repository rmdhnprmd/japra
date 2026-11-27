import { CreditNotesWorkspace } from "@/components/erp/sales/CreditNotesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function SalesCreditNotesPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-credit-notes" }}>
      <CreditNotesWorkspace />
    </ErpRouteGuard>
  );
}

