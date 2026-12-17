import { TaxComplianceWorkspace } from "@/components/erp/finance/tax-compliance/TaxComplianceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceTaxCompliancePage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-tax-compliance",
      }}
    >
      <TaxComplianceWorkspace />
    </ErpRouteGuard>
  );
}
