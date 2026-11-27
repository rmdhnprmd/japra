import { AttendanceWorkspace } from "@/components/erp/hr/AttendanceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function HrAttendancePage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-attendance" }}>
      <AttendanceWorkspace />
    </ErpRouteGuard>
  );
}
