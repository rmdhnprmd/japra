import { GrnsWorkspace } from "@/components/erp/purchasing/GrnsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function PurchasingGrnPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "purchasing", subKey: "purchasing-grn" }}
    >
      <GrnsWorkspace />
    </ErpRouteGuard>
  );
}
