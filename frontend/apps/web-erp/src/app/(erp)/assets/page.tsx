import { AssetsWorkspace } from "@/components/erp/assets/AssetsWorkspace";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default function AssetsPage() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading Asset & Maintenance...">
      <AssetsWorkspace />
    </ErpSuspenseBoundary>
  );
}
