import { ShiftsWorkspace } from "@/components/erp/hr/ShiftsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function HrShiftsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-shifts" }}>
      <ShiftsWorkspace />
    </ErpRouteGuard>
  );
}
