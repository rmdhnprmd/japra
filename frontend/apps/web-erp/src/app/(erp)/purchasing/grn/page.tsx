import { GrnsWorkspace } from "@/components/erp/purchasing/grn/GrnsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function PurchasingGrnPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
    >
      <GrnsWorkspace />
    </ErpRouteGuard>
  );
}
