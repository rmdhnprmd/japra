import { LeaveWorkspace } from "@/components/erp/hr/leave/LeaveWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function HrLeavePage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-leave" }}>
      <LeaveWorkspace />
    </ErpRouteGuard>
  );
}
