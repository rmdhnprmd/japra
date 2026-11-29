"use client";

import { useId } from "react";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

interface ErpArcGaugeProps {
  title: string;
  percentage: number;
  centerLabel?: string;
  emptyCaption?: string | null;
  primaryStatLabel: string;
  primaryStatValue: number;
  secondaryStatLabel: string;
  secondaryStatValue: number;
  secondaryAlert?: boolean;
  pillText: string;
  href: string;
  ctaLabel?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export function ErpArcGauge({
  title,
  percentage,
  centerLabel = "SLA On-Time",
  emptyCaption,
  primaryStatLabel,
  primaryStatValue,
  secondaryStatLabel,
  secondaryStatValue,
  secondaryAlert = false,
  pillText,
  href,
  ctaLabel = "Show",
}: ErpArcGaugeProps) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const startAngle = -215;
  const sweepTotal = 250;
  const endAngle = startAngle + sweepTotal;
  const valueEndAngle = startAngle + (sweepTotal * clamped) / 100;

  const trackPath = describeArc(100, 96, 72, startAngle, endAngle);
  const valuePath = clamped > 0 ? describeArc(100, 96, 72, startAngle, valueEndAngle) : null;

  const [stopStart, stopEnd] =
    clamped >= 90
      ? ["var(--accent)", "var(--erp-lime)"]
      : clamped >= 75
        ? ["var(--erp-tangerine)", "var(--erp-chartreuse)"]
        : ["var(--erp-coral)", "var(--erp-tangerine)"];

  return (
    <ErpBentoCard
      title={title}
      icon="approvals"
      headerHref={href}
      headerCta={ctaLabel}
      justifyBetween
    >
      <div className="relative mx-auto my-2 flex w-full max-w-[216px] flex-col items-center">
        <svg viewBox="0 0 200 154" className="w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor={stopStart} />
              <stop offset="100%" stopColor={stopEnd} />
            </linearGradient>
          </defs>
          <path d={trackPath} fill="none" stroke="var(--surface-2)" strokeWidth="14" strokeLinecap="round" />
          {valuePath ? (
            <path d={valuePath} fill="none" stroke={`url(#${gradId})`} strokeWidth="14" strokeLinecap="round" />
          ) : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-4">
          <span className="font-display text-4xl font-light tracking-[-0.03em] tabular-nums text-ink">
            {clamped}%
          </span>
          <span className="mt-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted">
            {centerLabel}
          </span>
        </div>
        {emptyCaption ? (
          <p className="-mt-2 text-center font-mono text-[10.5px] text-muted">{emptyCaption}</p>
        ) : null}
      </div>

      <div className="space-y-2.5 pt-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[14px] border border-line bg-surface-2/40 px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
              {primaryStatLabel}
            </p>
            <p className="mt-0.5 font-display text-xl font-light tabular-nums text-ink">
              {primaryStatValue}
            </p>
          </div>
          <div className="rounded-[14px] border border-line bg-surface-2/40 px-3 py-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
              {secondaryStatLabel}
            </p>
            <p
              className={`mt-0.5 font-display text-xl font-light tabular-nums ${
                secondaryAlert ? "text-[var(--erp-coral)]" : "text-ink"
              }`}
            >
              {secondaryStatValue}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <ErpTonePill>{pillText}</ErpTonePill>
          <span className="font-mono text-[10.5px] text-muted">Primary DB</span>
        </div>
      </div>
    </ErpBentoCard>
  );
}
