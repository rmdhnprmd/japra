import { MultiCurrencyWorkspace } from "@/components/erp/finance/multicurrency/MultiCurrencyWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceMultiCurrencyPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-currencies",
      }}
    >
      <MultiCurrencyWorkspace />
    </ErpRouteGuard>
  );
}
