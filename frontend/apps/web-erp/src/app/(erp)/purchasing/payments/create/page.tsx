import { CreateApPaymentWorkspace } from "@/components/erp/purchasing/payments/CreateApPaymentWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateApPaymentPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-payments",
      }}
      requireOperationalMutation
      requirePermissions={[
        "purchasing.pay_bill",
        "finance.pay_disbursement",
        "approvals.approve_level1",
      ]}
    >
      <CreateApPaymentWorkspace />
    </ErpRouteGuard>
  );
}
