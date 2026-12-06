import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { SalesChannelsView } from "@/components/sales/SalesChannelsView";

export default function SalesChannelsPage() {
  return (
    <div className="pt-5 lg:pt-6">
      <ErpPageSheet flush>
        <SalesChannelsView />
      </ErpPageSheet>
    </div>
  );
}
