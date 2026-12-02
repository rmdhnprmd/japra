import { ShiftsWorkspace } from "@/components/erp/hr/shifts/ShiftsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function HrShiftsPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-shifts" }}>
      <ShiftsWorkspace />
    </ErpRouteGuard>
  );
}
