import { StaffWorkspace } from "@/components/erp/hr/StaffWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function HrStaffPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-staff" }}>
      <StaffWorkspace />
    </ErpRouteGuard>
  );
}
