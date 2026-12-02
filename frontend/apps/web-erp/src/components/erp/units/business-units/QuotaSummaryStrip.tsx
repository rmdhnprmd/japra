import type { UnitsIndexResponseDto } from "@japra/api-contract";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface QuotaSummaryStripProps {
  quotas: UnitsIndexResponseDto["quotas"];
}

export function QuotaSummaryStrip({ quotas }: QuotaSummaryStripProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <ErpStatCard
        label={`Business Unit Quota (${formatEnumLabel(quotas.tier)})`}
        value={
          <p className="font-display text-xl font-semibold text-ink">
            {quotas.active_business_units} / {quotas.max_business_units ?? "∞"}
          </p>
        }
        footer={`Allowed types: ${quotas.allowed_unit_types.map((t) => formatEnumLabel(t)).join(", ")}`}
      />
      <ErpStatCard
        label="Active Branch Quota"
        value={
          <p className="font-display text-xl font-semibold text-ink">
            {quotas.active_branches} / {quotas.max_branches ?? "∞"}
          </p>
        }
        footer={`Max POS devices per branch: ${quotas.max_pos_devices_per_branch ?? "Per contract"}`}
      />
      <ErpStatCard
        label="Plan Add-ons"
        value={
          <p className="text-xs font-medium text-ink">
            {quotas.allowed_addons.map((addon) => formatEnumLabel(addon)).join(" · ")}
          </p>
        }
        footer={`Inter-Unit Requisition: ${quotas.can_inter_unit_requisition ? "Included" : "Business+ plan"}`}
      />
    </div>
  );
}
