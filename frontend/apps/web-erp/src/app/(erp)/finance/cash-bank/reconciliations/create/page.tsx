import { CreateBankReconciliationWorkspace } from "@/components/erp/finance/cash-bank/CreateBankReconciliationWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateFinanceBankReconciliationPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-cash-bank",
      }}
      requirePermissions={["finance.reconcile_bank", "finance.journal_create"]}
      requireOperationalMutation
    >
      <CreateBankReconciliationWorkspace />
    </ErpRouteGuard>
  );
}
