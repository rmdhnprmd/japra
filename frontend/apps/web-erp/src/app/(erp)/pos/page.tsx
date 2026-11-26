import { Suspense } from "react";
import { PosWorkspace } from "@/components/erp/pos/PosWorkspace";
import { ErpStatusBox } from "@/components/erp/shared/ErpStatusBox";

export default function PosPage() {
  return (
    <Suspense fallback={<ErpStatusBox message="Memuat modul Point of Sale..." />}>
      <PosWorkspace />
    </Suspense>
  );
}
