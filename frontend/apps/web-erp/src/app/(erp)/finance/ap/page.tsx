import { ApWorkspace } from "@/components/erp/finance/ap/ApWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceApPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-ap" }}>
      <ApWorkspace />
    </ErpRouteGuard>
  );
}

