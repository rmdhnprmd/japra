import { DimensionsWorkspace } from "@/components/erp/finance/dimensions/DimensionsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function FinanceDimensionsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "finance",
        subKey: "finance-dimensions",
      }}
    >
      <DimensionsWorkspace />
    </ErpRouteGuard>
  );
}
