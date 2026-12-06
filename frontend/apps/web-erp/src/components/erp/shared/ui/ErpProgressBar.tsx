"use client";

import { cn } from "@/lib/utils";

type ProgressHeight = "xs" | "sm" | "md";
type ProgressTrackTone = "surface" | "bg" | "heatmap" | "line";
type ProgressBarTone = "accent" | "positive" | "warning" | "danger" | "lime";

const HEIGHT_CLASSES: Record<ProgressHeight, string> = {
  xs: "h-[3px]",
  sm: "h-1.5",
  md: "h-2",
};

const TRACK_CLASSES: Record<ProgressTrackTone, string> = {
  surface: "bg-surface-2",
  bg: "bg-bg",
  heatmap: "bg-[var(--erp-heatmap-empty)]",
  line: "bg-line",
};

const BAR_CLASSES: Record<ProgressBarTone, string> = {
  accent: "bg-accent",
  positive: "bg-positive",
  warning: "bg-warning",
  danger: "bg-danger",
  lime: "bg-[var(--erp-lime)]",
};

export interface ErpProgressSegment {
  value: number;
  color: string;
}

export interface ErpProgressBarProps {
  /** Current value (0–100 by default, or scaled against `max`). */
  value?: number;
  max?: number;
  /** Minimum rendered fill percentage when `value > 0`. */
  minVisiblePercent?: number;
  /** Optional multi-segment bars rendered inline inside the same track. */
  segments?: ReadonlyArray<ErpProgressSegment>;
  height?: ProgressHeight;
  trackTone?: ProgressTrackTone;
  tone?: ProgressBarTone;
  /** Optional explicit CSS color (e.g. `var(--erp-lime)` or category color) overriding `tone`. */
  barColor?: string;
  hideEmptyFill?: boolean;
  className?: string;
  barClassName?: string;
}

function computeProgressSegments(
  segments: ReadonlyArray<ErpProgressSegment>,
  max: number,
) {
  return segments.reduce<{
    remainingPct: number;
    items: Array<{ widthPct: number; color: string }>;
  }>(
    (acc, seg) => {
      const raw = max > 0 ? (seg.value / max) * 100 : 0;
      const clampedSeg = Math.max(0, Math.min(acc.remainingPct, raw));
      if (clampedSeg <= 0) return acc;
      return {
        remainingPct: Math.max(0, acc.remainingPct - clampedSeg),
        items: [...acc.items, { widthPct: clampedSeg, color: seg.color }],
      };
    },
    { remainingPct: 100, items: [] },
  ).items;
}

/**
 * Standardized horizontal progress bar supporting operational telemetry, KPI cards, and tables.
 */
export function ErpProgressBar({
  value = 0,
  max = 100,
  minVisiblePercent = 0,
  segments,
  height = "sm",
  trackTone = "surface",
  tone = "accent",
  barColor,
  hideEmptyFill = false,
  className,
  barClassName,
}: ErpProgressBarProps) {
  if (segments) {
    const computedSegments = computeProgressSegments(segments, max);

    return (
      <div
        className={cn(
          "flex w-full overflow-hidden rounded-full",
          HEIGHT_CLASSES[height],
          TRACK_CLASSES[trackTone],
          className,
        )}
      >
        {computedSegments.map((seg, idx) => (
          <div
            key={`${seg.color}-${idx}`}
            className={cn(
              "h-full rounded-full transition-all duration-300",
              idx > 0 && "ml-0.5",
              barClassName,
            )}
            style={{ width: `${seg.widthPct}%`, backgroundColor: seg.color }}
          />
        ))}
      </div>
    );
  }

  const ratio = max > 0 ? (value / max) * 100 : 0;
  const clamped = Math.max(0, Math.min(100, ratio));
  const widthPct =
    clamped > 0 && minVisiblePercent > 0 ? Math.max(minVisiblePercent, clamped) : clamped;

  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full",
        HEIGHT_CLASSES[height],
        TRACK_CLASSES[trackTone],
        className,
      )}
    >
      {hideEmptyFill && widthPct <= 0 ? null : (
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            !barColor && BAR_CLASSES[tone],
            barClassName,
          )}
          style={{
            width: `${widthPct}%`,
            ...(barColor ? { backgroundColor: barColor } : {}),
          }}
        />
      )}
    </div>
  );
}
