import { CreateOpeningBalanceWorkspace } from "@/components/erp/finance/coa/CreateOpeningBalanceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateFinanceOpeningBalancePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-coa",
      }}
      requirePermissions={["finance.journal_create", "finance.period_lock"]}
      requireOperationalMutation
    >
      <CreateOpeningBalanceWorkspace />
    </ErpRouteGuard>
  );
}
