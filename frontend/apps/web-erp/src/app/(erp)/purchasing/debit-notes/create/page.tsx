import { CreateDebitNoteWorkspace } from "@/components/erp/purchasing/debit-notes/CreateDebitNoteWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateDebitNotePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-debit-notes",
      }}
      requireOperationalMutation
      requirePermissions={["purchasing.create_po"]}
    >
      <CreateDebitNoteWorkspace />
    </ErpRouteGuard>
  );
}
