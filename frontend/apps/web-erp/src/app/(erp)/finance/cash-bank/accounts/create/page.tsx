import { CreateCashBankAccountWorkspace } from "@/components/erp/finance/cash-bank/CreateCashBankAccountWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateFinanceCashBankAccountPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-cash-bank",
      }}
      requirePermissions={["finance.reconcile_bank", "finance.journal_create"]}
      requireOperationalMutation
    >
      <CreateCashBankAccountWorkspace />
    </ErpRouteGuard>
  );
}
