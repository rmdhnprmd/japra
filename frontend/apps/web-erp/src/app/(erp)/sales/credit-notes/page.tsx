import { CreditNotesWorkspace } from "@/components/erp/sales/credit-notes/CreditNotesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesCreditNotesPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "sales", subKey: "sales-credit-notes" }}>
      <CreditNotesWorkspace />
    </ErpRouteGuard>
  );
}

