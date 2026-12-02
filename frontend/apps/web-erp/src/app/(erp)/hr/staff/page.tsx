import { StaffWorkspace } from "@/components/erp/hr/staff/StaffWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function HrStaffPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-staff" }}>
      <StaffWorkspace />
    </ErpRouteGuard>
  );
}
