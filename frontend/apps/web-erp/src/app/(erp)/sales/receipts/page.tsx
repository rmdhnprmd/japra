import { CustomerReceiptsWorkspace } from "@/components/erp/sales/receipts/CustomerReceiptsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CustomerReceiptsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{ operationKey: "sales", subKey: "sales-receipts" }}
    >
      <CustomerReceiptsWorkspace />
    </ErpRouteGuard>
  );
}
