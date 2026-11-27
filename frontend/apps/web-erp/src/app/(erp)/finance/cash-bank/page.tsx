import { CashBankWorkspace } from "@/components/erp/finance/CashBankWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinanceCashBankPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-cash-bank" }}>
      <CashBankWorkspace />
    </ErpRouteGuard>
  );
}

