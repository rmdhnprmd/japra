import { SalesChannelsWorkspace } from "@/components/erp/sales/channels/SalesChannelsWorkspace";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";

export default function SalesChannelsPage() {
  return (
    <ErpRouteGuard
      requireAddon="SALES_CHANNELS"
      requirePermissions={[
        "sales_channels.view",
        "sales_channels.manage",
        "sales_channels.reconcile_settlement",
      ]}
    >
      <SalesChannelsWorkspace />
    </ErpRouteGuard>
  );
}
