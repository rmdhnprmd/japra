import { ApWorkspace } from "@/components/erp/finance/ApWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function FinanceApPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "finance", subKey: "finance-ap" }}>
      <ApWorkspace />
    </ErpRouteGuard>
  );
}

