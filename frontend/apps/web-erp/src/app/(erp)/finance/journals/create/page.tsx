import { CreateManualJournalWorkspace } from "@/components/erp/finance/journals/CreateManualJournalWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceJournalCreatePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "finance", subKey: "finance-journals" }}
      requirePermissions={["finance.journal_create"]}
      requireOperationalMutation
    >
      <CreateManualJournalWorkspace />
    </ErpRouteGuard>
  );
}
