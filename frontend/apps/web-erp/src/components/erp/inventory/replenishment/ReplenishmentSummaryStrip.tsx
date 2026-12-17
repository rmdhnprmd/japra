import type { ReplenishmentSummaryDto } from "@japra/api-contract";
import { ErpMetricsGridStrip } from "@/components/erp/shared/ui/ErpMetricsGridStrip";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

export function ReplenishmentSummaryStrip({
  summary,
}: {
  summary: ReplenishmentSummaryDto;
}) {
  return (
    <ErpMetricsGridStrip
      ariaLabel="Replenishment summary"
      items={[
        {
          label: "Monitored SKUs",
          value: formatGroupedNumber(summary.total_tracked_items),
        },
        {
          label: "Critical (Out / Negative)",
          value: formatGroupedNumber(summary.critical_count),
          tone: summary.critical_count > 0 ? "danger" : "default",
        },
        {
          label: "Low Below Reorder",
          value: formatGroupedNumber(summary.low_count),
          tone: summary.low_count > 0 ? "warning" : "default",
        },
        {
          label: "Covered by Incoming",
          value: formatGroupedNumber(summary.covered_count),
          tone: "positive",
        },
        {
          label: "Total Net Shortfall",
          value: formatGroupedNumber(summary.total_shortfall_qty),
          tone: summary.total_shortfall_qty > 0 ? "warning" : "default",
        },
      ]}
    />
  );
}
