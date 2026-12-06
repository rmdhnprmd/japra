import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { PdpComplianceView } from "../../../../components/workspace/PdpComplianceView";

export default function WorkspacePdpCompliancePage() {
  return (
    <div className="pt-5 lg:pt-6">
      <ErpPageSheet flush>
        <PdpComplianceView />
      </ErpPageSheet>
    </div>
  );
}
