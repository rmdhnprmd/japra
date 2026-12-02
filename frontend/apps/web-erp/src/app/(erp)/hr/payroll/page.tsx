import { PayrollWorkspace } from "@/components/erp/hr/payroll/PayrollWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function HrPayrollPage() {
  return (
    <ErpRouteGuard requireOperationSubItem={{ operationKey: "hr", subKey: "hr-payroll" }}>
      <PayrollWorkspace />
    </ErpRouteGuard>
  );
}
