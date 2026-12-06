"use client";

interface KpiRadarLegendBarProps {
  subtitle?: string;
}

/**
 * Quiet sub-header metadata & chart legend strip beneath the bento card header,
 * aligned with Sales Trend and Receivables vs. Payables monospace captions.
 */
export function KpiRadarLegendBar({ subtitle }: KpiRadarLegendBarProps) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <span className="font-mono text-[11px] text-muted">
        {subtitle ?? "Last 30 days vs target"}
      </span>

      <div className="flex items-center gap-3 font-mono text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[var(--accent)]" aria-hidden />
          <span>Actual</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-3 border-t-[1.5px] border-dashed border-ink/45"
            aria-hidden
          />
          <span>Target</span>
        </span>
      </div>
    </div>
  );
}
