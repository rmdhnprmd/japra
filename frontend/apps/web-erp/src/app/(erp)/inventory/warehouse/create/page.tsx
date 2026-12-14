import { CreateWarehouseRecordWorkspace } from "@/components/erp/inventory/warehouse/CreateWarehouseRecordWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function CreateInventoryWarehouseRecordPage() {
  return (
    <ErpRouteGuard
      requireOperationSubItem={{
        operationKey: "inventory",
        subKey: "inventory-warehouse",
      }}
      requirePermissions={[
        "inventory.manage_products",
        "inventory.receive_stock",
        "inventory.stock_opname",
      ]}
      requireOperationalMutation
    >
      <CreateWarehouseRecordWorkspace />
    </ErpRouteGuard>
  );
}
