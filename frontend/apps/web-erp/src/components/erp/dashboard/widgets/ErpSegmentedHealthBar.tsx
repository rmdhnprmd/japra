"use client";

import type { ReactNode } from "react";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import type { ErpIconKey } from "../../shared/ui/ErpSolidIcon";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

export interface SegmentedBarItem {
  key: string;
  widthPct: number;
  color: string;
  title?: string;
}

export function ErpSegmentedBar({
  items,
  ariaLabel,
  className = "mt-3",
}: {
  items: SegmentedBarItem[];
  ariaLabel?: string;
  className?: string;
}) {
  const hasItems = items.length > 0;

  return (
    <div
      className={`${className} flex h-[3px] w-full gap-1 rounded-full ${
        hasItems ? "" : "bg-[var(--erp-heatmap-empty)]"
      }`}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
    >
      {items.map((item) => (
        <span
          key={item.key}
          style={{
            width: `${item.widthPct}%`,
            backgroundColor: item.color,
          }}
          className="h-full rounded-full transition-all duration-500 ease-out"
          title={item.title}
        />
      ))}
    </div>
  );
}

export interface HealthBarSegment {
  key: string;
  label: string;
  value: number;
  displayValue: string;
  colorVar: string;
}

interface ErpSegmentedHealthBarProps {
  title: string;
  icon: ErpIconKey;
  iconToneClass?: string;
  badgeText?: string;
  heroMetric: string;
  heroCaption: string;
  segments: HealthBarSegment[];
  footer?: ReactNode;
}

export function ErpSegmentedHealthBar({
  title,
  icon,
  iconToneClass = "bg-tint-sky text-[var(--tint-ink-sky)]",
  badgeText,
  heroMetric,
  heroCaption,
  segments,
  footer,
}: ErpSegmentedHealthBarProps) {
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);

  return (
    <ErpBentoCard
      title={title}
      icon={icon}
      iconToneClass={iconToneClass}
      headerRight={badgeText ? <ErpTonePill>{badgeText}</ErpTonePill> : null}
      justifyBetween
    >
      <div>
        <p className="mt-4 font-display text-3xl font-light tracking-[-0.03em] tabular-nums text-ink">
          {heroMetric}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-muted">{heroCaption}</p>

        <ErpSegmentedBar
          className="mt-4"
          items={
            total > 0
              ? segments
                  .filter((seg) => seg.value > 0)
                  .map((seg) => ({
                    key: seg.key,
                    widthPct: Math.max(6, (seg.value / total) * 100),
                    color: seg.colorVar,
                    title: `${seg.label}: ${seg.displayValue}`,
                  }))
              : []
          }
        />

        <div className="mt-3 space-y-2">
          {segments.map((seg) => (
            <div key={seg.key} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-muted">
                <ErpLegendDot color={seg.colorVar} />
                <span>{seg.label}</span>
              </span>
              <span className="font-mono text-[12px] font-medium tabular-nums text-ink">
                {seg.displayValue}
              </span>
            </div>
          ))}
        </div>
      </div>

      {footer ? <div className="mt-4 border-t border-line pt-3">{footer}</div> : null}
    </ErpBentoCard>
  );
}
