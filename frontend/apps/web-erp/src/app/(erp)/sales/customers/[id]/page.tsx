import { CustomerDetailWorkspace } from "@/components/erp/sales/customers/CustomerDetailWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";

export default async function SalesCustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-customers" }}
    >
      <ErpSuspenseBoundary loadingMessage="Loading Customer Details...">
        <CustomerDetailWorkspace customerId={id} />
      </ErpSuspenseBoundary>
    </ErpRouteGuard>
  );
}
