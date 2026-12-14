"use client";

import type { WarehouseOverviewDto } from "@japra/api-contract";
import { cn } from "@/lib/utils";
import { formatGroupedNumber } from "@/lib/workspace/formatters";

interface WarehouseMetricsStripProps {
  overview: WarehouseOverviewDto;
  className?: string;
}

/**
 * Quiet-luxury architectural KPI summary strip inside the warehouse sheet.
 */
export function WarehouseMetricsStrip({ overview, className }: WarehouseMetricsStripProps) {
  const metrics = [
    {
      label: "Active Bins",
      value: formatGroupedNumber(overview.active_bins),
      toneClass: "text-ink",
    },
    {
      label: "Active Batches",
      value: formatGroupedNumber(overview.active_batches),
      toneClass: "text-ink",
    },
    {
      label: "Units Tracked",
      value: formatGroupedNumber(Number(overview.total_units_tracked)),
      toneClass: "text-ink",
    },
    {
      label: "Expiring ≤ 30d",
      value: formatGroupedNumber(overview.expiring_soon_30d),
      toneClass: overview.expiring_soon_30d > 0 ? "text-warning-ink" : "text-ink",
    },
    {
      label: "Expired",
      value: formatGroupedNumber(overview.expired_batches),
      toneClass: overview.expired_batches > 0 ? "text-danger-ink" : "text-ink",
    },
    {
      label: "Quarantined",
      value: formatGroupedNumber(overview.quarantined_batches),
      toneClass: overview.quarantined_batches > 0 ? "text-warning-ink" : "text-ink",
    },
  ];

  return (
    <section
      aria-label="Warehouse telemetry summary"
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-bg/45",
        className,
      )}
    >
      <dl className="grid grid-cols-2 divide-x divide-y divide-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="px-4 py-3.5">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {metric.label}
            </dt>
            <dd
              className={cn(
                "mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums",
                metric.toneClass,
              )}
            >
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
