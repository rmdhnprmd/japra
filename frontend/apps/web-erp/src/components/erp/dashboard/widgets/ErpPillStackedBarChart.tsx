"use client";

import type { DashboardSalesTrendPointDto } from "@japra/api-contract";
import { useState } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";

interface ErpPillStackedBarChartProps {
  title: string;
  heroMetric: string;
  subtitle: string;
  points: DashboardSalesTrendPointDto[];
  emptyCaption?: string;
}

const CHART_WIDTH = 420;
const TRACK_TOP = 10;
const TRACK_HEIGHT = 112;
const BAR_WIDTH = 14;
const SEGMENT_GAP = 3;

const SERIES_LEGEND = [
  { label: "B2B", dotClassName: "bg-[var(--erp-lime)]" },
  { label: "POS", dotClassName: "bg-[var(--erp-sky)]" },
] as const;

export function ErpPillStackedBarChart({
  title,
  heroMetric,
  subtitle,
  points,
  emptyCaption = "No posted sales in the last 14 days.",
}: ErpPillStackedBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safePoints = points.slice(-14);
  const maxTotal = Math.max(0, ...safePoints.map((p) => p.total_sales));
  const hasSales = maxTotal > 0;
  const colWidth = safePoints.length > 0 ? CHART_WIDTH / safePoints.length : CHART_WIDTH;
  const activePoint = hoveredIdx !== null ? safePoints[hoveredIdx] ?? null : null;

  return (
    <ErpBentoCard
      title={title}
      icon="trend"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      justifyBetween
      headerRight={
        <div className="flex items-center gap-2">
          {SERIES_LEGEND.map((item) => (
            <ErpStatusBadge
              key={item.label}
              tone="surface"
              className="gap-1.5 border-line py-1 text-[10.5px] font-normal"
            >
              <span className={`size-2 rounded-full ${item.dotClassName}`} aria-hidden />
              <span>{item.label}</span>
            </ErpStatusBadge>
          ))}
        </div>
      }
    >
      <div>
        <p className="mt-3 font-display text-3xl font-light tracking-[-0.03em] tabular-nums text-ink">
          {heroMetric}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-muted">{subtitle}</p>
      </div>

      <div className="relative mt-4">
        {activePoint && hoveredIdx !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-line-strong bg-[var(--glass-strong)] px-3 py-1 font-mono text-[10.5px] text-ink shadow-md backdrop-blur-md"
          >
            {activePoint.label} · B2B {formatIdr(activePoint.b2b_sales)} · POS{" "}
            {formatIdr(activePoint.pos_sales)} · {activePoint.orders_count} orders
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${CHART_WIDTH} 146`}
          className="h-40 w-full overflow-visible"
          role="img"
          aria-label={`${title} bar chart`}
        >
          {safePoints.map((point, idx) => {
            const cx = idx * colWidth + colWidth / 2;
            const barX = cx - BAR_WIDTH / 2;
            const totalH = hasSales
              ? Math.max(point.total_sales > 0 ? 8 : 0, (point.total_sales / maxTotal) * TRACK_HEIGHT)
              : 0;
            const hasBoth = point.b2b_sales > 0 && point.pos_sales > 0;
            const usableH = hasBoth ? Math.max(8, totalH - SEGMENT_GAP) : totalH;
            const b2bH =
              point.b2b_sales > 0 && point.total_sales > 0
                ? Math.max(4, (point.b2b_sales / point.total_sales) * usableH)
                : 0;
            const posH =
              point.pos_sales > 0 && point.total_sales > 0 ? Math.max(4, usableH - b2bH) : 0;
            const b2bY = TRACK_TOP + TRACK_HEIGHT - b2bH;
            const posY = TRACK_TOP + TRACK_HEIGHT - b2bH - (hasBoth ? SEGMENT_GAP : 0) - posH;
            const isHovered = hoveredIdx === idx;
            const showLabel = idx === 0 || idx === 4 || idx === 9 || idx === safePoints.length - 1;

            return (
              <g
                key={point.date}
                tabIndex={0}
                aria-label={`${point.label}: ${formatIdr(point.total_sales)}`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer outline-none"
              >
                <rect x={barX} y={TRACK_TOP} width={BAR_WIDTH} height={TRACK_HEIGHT} rx="6" fill="var(--surface-2)" opacity={isHovered ? 0.95 : 0.65} />
                {b2bH > 0 ? (
                  <rect x={barX} y={b2bY} width={BAR_WIDTH} height={b2bH} rx="5" fill="var(--erp-lime)" opacity={hoveredIdx === null || isHovered ? 1 : 0.55} />
                ) : null}
                {posH > 0 ? (
                  <rect x={barX} y={posY} width={BAR_WIDTH} height={posH} rx="5" fill="var(--erp-sky)" opacity={hoveredIdx === null || isHovered ? 1 : 0.55} />
                ) : null}
                {showLabel ? (
                  <text x={cx} y={140} textAnchor="middle" fill="var(--muted)" fontSize="10" fontFamily="var(--font-mono)">
                    {point.label}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>

        {!hasSales ? (
          <p className="mt-1 text-center font-mono text-[11px] text-muted">{emptyCaption}</p>
        ) : null}
      </div>
    </ErpBentoCard>
  );
}
