import { CreateCreditNoteWorkspace } from "@/components/erp/sales/credit-notes/CreateCreditNoteWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateCreditNotePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "sales",
        subKey: "sales-credit-notes",
      }}
      requireOperationalMutation
      requirePermissions={["sales.create_order"]}
    >
      <CreateCreditNoteWorkspace />
    </ErpRouteGuard>
  );
}
