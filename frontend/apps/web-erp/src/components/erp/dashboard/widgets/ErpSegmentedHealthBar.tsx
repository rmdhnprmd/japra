"use client";

import type { ReactNode } from "react";
import type { ErpIconKey } from "../../shared/ui/ErpSolidIcon";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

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

        <div className="mt-4 flex h-1.5 w-full overflow-hidden rounded-full bg-surface-2 p-0.5">
          {total > 0 ? (
            <div className="flex h-full w-full gap-1">
              {segments.map((seg) => {
                if (seg.value <= 0) return null;
                const pct = Math.max(6, (seg.value / total) * 100);
                return (
                  <span
                    key={seg.key}
                    style={{ width: `${pct}%`, backgroundColor: seg.colorVar }}
                    className="h-full rounded-full"
                    title={`${seg.label}: ${seg.displayValue}`}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="mt-3 space-y-2">
          {segments.map((seg) => (
            <div key={seg.key} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-muted">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.colorVar }}
                  aria-hidden
                />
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
