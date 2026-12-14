import { ApPaymentDetailWorkspace } from "@/components/erp/purchasing/payments/ApPaymentDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function ApPaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "purchasing",
        subKey: "purchasing-payments",
      }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading AP Payment...">
        <ApPaymentDetailWorkspace paymentId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
