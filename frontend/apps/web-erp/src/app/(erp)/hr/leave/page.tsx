import { LeaveWorkspace } from "@/components/erp/hr/LeaveWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function HrLeavePage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-leave" }}>
      <LeaveWorkspace />
    </ErpRouteGuard>
  );
}
