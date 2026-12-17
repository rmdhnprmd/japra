import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErpLegendDot } from "./ErpLegendDot";
import { ErpProgressBar } from "./ErpProgressBar";

export type ErpSummaryFigureTone = "default" | "positive" | "warning" | "danger";

export interface ErpSummaryBreakdownItem {
  key: string;
  label: string;
  value: number;
  color: string;
  /** Whether to draw a colored bar segment (defaults to true; set false for track remainder items). */
  inBar?: boolean;
  /** Whether to render the legend entry (defaults to true). */
  visible?: boolean;
}

interface ErpSummaryBreakdownProps {
  total: number;
  items: ReadonlyArray<ErpSummaryBreakdownItem>;
  className?: string;
}

function formatSharePercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  return `${Math.round((part / total) * 100)}%`;
}

/**
 * Standardized multi-segment progress bar and percentage legend used inside
 * `ErpSummaryStrip` primary blocks.
 */
export function ErpSummaryBreakdown({
  total,
  items,
  className,
}: ErpSummaryBreakdownProps) {
  const segments = items
    .filter((item) => item.inBar !== false)
    .map((item) => ({ value: item.value, color: item.color }));
  const legendItems = items.filter((item) => item.visible !== false);

  return (
    <div className={cn("max-w-md space-y-2.5", className)}>
      <ErpProgressBar height="xs" trackTone="line" max={total} segments={segments} />
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
        {legendItems.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <ErpLegendDot color={item.color} />
            {item.label}{" "}
            <span className="tabular-nums text-ink">
              {formatSharePercent(item.value, total)}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export interface ErpSummaryFigure {
  key: string;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: ErpSummaryFigureTone;
}

interface ErpSummaryStripProps {
  /** The one headline figure the surface is about; rendered larger on the left. */
  primary: Omit<ErpSummaryFigure, "key" | "tone"> & { children?: ReactNode };
  /** Supporting figures, separated by hairlines rather than boxed into cards. */
  figures: ReadonlyArray<ErpSummaryFigure>;
  ariaLabel: string;
  className?: string;
}

const TONE_CLASSES: Record<ErpSummaryFigureTone, string> = {
  default: "text-ink",
  positive: "text-positive",
  warning: "text-warning",
  danger: "text-danger",
};

const FIGURE_COLS: Record<number, string> = {
  1: "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]",
  2: "lg:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))]",
  3: "lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]",
  4: "lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]",
};

/**
 * Quiet statement-style summary: one headline figure plus a few supporting
 * figures divided by hairlines. Use instead of a row of identical stat cards
 * when a surface has a single number that matters most.
 */
export function ErpSummaryStrip({ primary, figures, ariaLabel, className }: ErpSummaryStripProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "grid gap-x-8 gap-y-6",
        FIGURE_COLS[Math.min(figures.length, 4)] ?? FIGURE_COLS[3],
        className,
      )}
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{primary.label}</p>
        <div className="mt-2 text-[1.875rem] font-semibold leading-none tracking-[-0.025em] tabular-nums text-ink sm:text-[2.125rem]">
          {primary.value}
        </div>
        {primary.hint ? <div className="mt-2.5 text-xs text-muted">{primary.hint}</div> : null}
        {primary.children ? <div className="mt-5">{primary.children}</div> : null}
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-line pt-5 sm:grid-cols-3 lg:contents lg:border-0 lg:pt-0">
        {figures.map((figure) => (
          <div key={figure.key} className="min-w-0 lg:border-l lg:border-line lg:pl-8">
            <p className="text-xs font-medium text-muted">{figure.label}</p>
            <div
              className={cn(
                "mt-2 truncate text-lg font-semibold leading-tight tracking-[-0.015em] tabular-nums",
                TONE_CLASSES[figure.tone ?? "default"],
              )}
            >
              {figure.value}
            </div>
            {figure.hint ? (
              <div className="mt-1 text-[11.5px] leading-snug text-muted">{figure.hint}</div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
