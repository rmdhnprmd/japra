import { CreateTaxAmendmentWorkspace } from "@/components/erp/finance/periods-claims/CreateTaxAmendmentWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateFinanceTaxAmendmentPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-periods",
      }}
      requirePermissions={["finance.reconcile_bank", "finance.journal_create"]}
      requireOperationalMutation
    >
      <CreateTaxAmendmentWorkspace />
    </ErpRouteGuard>
  );
}
