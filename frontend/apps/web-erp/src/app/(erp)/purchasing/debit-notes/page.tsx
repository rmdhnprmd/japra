import { DebitNotesWorkspace } from "@/components/erp/purchasing/debit-notes/DebitNotesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingDebitNotesPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-debit-notes",
      }}
    >
      <DebitNotesWorkspace />
    </ErpRouteGuard>
  );
}
