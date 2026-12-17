import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ErpMetricsGridTone = "default" | "positive" | "warning" | "danger" | "muted";

export interface ErpMetricsGridItem {
  label: string;
  value: ReactNode;
  tone?: ErpMetricsGridTone;
}

const TONE_CLASSES: Record<ErpMetricsGridTone, string> = {
  default: "text-ink",
  positive: "text-positive",
  warning: "text-warning-ink",
  danger: "text-danger-ink",
  muted: "text-muted",
};

const PANEL_GRID_COLS: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-3 lg:grid-cols-5",
  6: "sm:grid-cols-3 lg:grid-cols-6",
};

const HAIRLINE_GRID_COLS: Record<number, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
  5: "sm:grid-cols-3 lg:grid-cols-5",
  6: "sm:grid-cols-3 lg:grid-cols-6",
};

interface ErpMetricsGridStripProps {
  items: ReadonlyArray<ErpMetricsGridItem>;
  ariaLabel?: string;
  /** `panel` wraps metrics in a bordered architectural surface; `hairline` renders an unboxed bottom-bordered row. */
  variant?: "panel" | "hairline";
  className?: string;
}

/**
 * Uniform multi-column KPI strip divided by hairlines. Use when all metrics share
 * equal weight (as opposed to `ErpSummaryStrip`, which emphasizes one primary headline figure).
 */
export function ErpMetricsGridStrip({
  items,
  ariaLabel,
  variant = "panel",
  className,
}: ErpMetricsGridStripProps) {
  const colCount = Math.min(Math.max(items.length, 2), 6);

  if (variant === "hairline") {
    return (
      <dl
        aria-label={ariaLabel}
        className={cn(
          "grid grid-cols-2 gap-y-4 border-b border-line pb-4 lg:gap-x-0 lg:divide-x lg:divide-line",
          HAIRLINE_GRID_COLS[colCount],
          className,
        )}
      >
        {items.map((item) => (
          <div key={item.label} className="min-w-0 lg:px-5 lg:first:pl-0 lg:last:pr-0">
            <dt className="text-[11.5px] font-medium text-muted">{item.label}</dt>
            <dd
              className={cn(
                "mt-1 truncate font-mono text-sm font-semibold tracking-tight tabular-nums",
                TONE_CLASSES[item.tone ?? "default"],
              )}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "overflow-hidden rounded-2xl border border-line bg-bg/45",
        className,
      )}
    >
      <dl
        className={cn(
          "grid grid-cols-2 divide-x divide-y divide-line lg:divide-y-0",
          PANEL_GRID_COLS[colCount],
        )}
      >
        {items.map((item) => (
          <div key={item.label} className="px-4 py-3.5">
            <dt className="font-mono text-[10px] uppercase tracking-wider text-muted">
              {item.label}
            </dt>
            <dd
              className={cn(
                "mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums",
                TONE_CLASSES[item.tone ?? "default"],
              )}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
