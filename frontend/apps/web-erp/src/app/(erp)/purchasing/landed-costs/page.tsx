import { LandedCostsWorkspace } from "@/components/erp/purchasing/landed-costs/LandedCostsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingLandedCostsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-landed-costs" }}
    >
      <LandedCostsWorkspace />
    </ErpRouteGuard>
  );
}
