import { PurchasingWithholdingTaxesWorkspace } from "@/components/erp/purchasing/withholding-taxes/PurchasingWithholdingTaxesWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingWithholdingTaxesPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-withholding-taxes",
      }}
    >
      <PurchasingWithholdingTaxesWorkspace />
    </ErpRouteGuard>
  );
}
