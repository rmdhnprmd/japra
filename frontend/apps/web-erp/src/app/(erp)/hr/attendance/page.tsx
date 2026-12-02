import { AttendanceWorkspace } from "@/components/erp/hr/attendance/AttendanceWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function HrAttendancePage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-attendance" }}>
      <AttendanceWorkspace />
    </ErpRouteGuard>
  );
}
