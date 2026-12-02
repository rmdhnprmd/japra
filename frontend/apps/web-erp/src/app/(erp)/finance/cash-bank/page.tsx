import { CashBankWorkspace } from "@/components/erp/finance/cash-bank/CashBankWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceCashBankPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-cash-bank" }}>
      <CashBankWorkspace />
    </ErpRouteGuard>
  );
}

