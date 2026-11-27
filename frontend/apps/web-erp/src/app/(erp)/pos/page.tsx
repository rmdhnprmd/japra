import { Suspense } from "react";
import { PosWorkspace } from "@/components/erp/pos/PosWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";

export default function PosPage() {
  return (
    <ErpRouteGuard requireAddon="POS">
      <Suspense fallback={<ErpStatusBox message="Loading Point of Sale module..." />}>
        <PosWorkspace />
      </Suspense>
    </ErpRouteGuard>
  );
}
