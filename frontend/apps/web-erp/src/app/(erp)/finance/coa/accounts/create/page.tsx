import { CreateCoaAccountWorkspace } from "@/components/erp/finance/coa/CreateCoaAccountWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateFinanceCoaAccountPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-coa",
      }}
      requirePermissions={["finance.journal_create", "finance.period_lock"]}
      requireOperationalMutation
    >
      <CreateCoaAccountWorkspace />
    </ErpRouteGuard>
  );
}
