import { InventoryReportsWorkspace } from "@/components/erp/inventory/reports/InventoryReportsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function InventoryReportsPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-reports",
      }}
    >
      <InventoryReportsWorkspace />
    </ErpRouteGuard>
  );
}
