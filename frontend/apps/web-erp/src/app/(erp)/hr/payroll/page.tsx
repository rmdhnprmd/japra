import { PayrollWorkspace } from "@/components/erp/hr/PayrollWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";

export default function HrPayrollPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-payroll" }}>
      <PayrollWorkspace />
    </ErpRouteGuard>
  );
}
