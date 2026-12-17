"use client";

import type { WarehouseOverviewDto } from "@japra/api-contract";
import {
  ErpMetricsGridStrip,
  type ErpMetricsGridItem,
} from "@/components/erp/shared/ui/ErpMetricsGridStrip";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface WarehouseMetricsStripProps {
  overview: WarehouseOverviewDto;
  className?: string;
}

/**
 * Quiet-luxury architectural KPI summary strip inside the warehouse sheet.
 */
export function WarehouseMetricsStrip({ overview, className }: WarehouseMetricsStripProps) {
  const metrics: ErpMetricsGridItem[] = [
    {
      label: "Active Bins",
      value: formatGroupedNumber(overview.active_bins),
    },
    {
      label: "Active Batches",
      value: formatGroupedNumber(overview.active_batches),
    },
    {
      label: "Units Tracked",
      value: formatGroupedNumber(Number(overview.total_units_tracked)),
    },
    {
      label: "Expiring ≤ 30d",
      value: formatGroupedNumber(overview.expiring_soon_30d),
      tone: overview.expiring_soon_30d > 0 ? "warning" : "default",
    },
    {
      label: "Expired",
      value: formatGroupedNumber(overview.expired_batches),
      tone: overview.expired_batches > 0 ? "danger" : "default",
    },
    {
      label: "Quarantined",
      value: formatGroupedNumber(overview.quarantined_batches),
      tone: overview.quarantined_batches > 0 ? "warning" : "default",
    },
  ];

  return (
    <ErpMetricsGridStrip
      ariaLabel="Warehouse telemetry summary"
      variant="panel"
      items={metrics}
      className={className}
    />
  );
}
