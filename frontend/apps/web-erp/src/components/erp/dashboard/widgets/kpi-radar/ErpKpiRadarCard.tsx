"use client";

import type { DashboardKpiRadarDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpBentoCard } from "../ErpBentoCard";
import { ErpTonePill } from "../ErpPills";
import { KpiRadarActionPill } from "./KpiRadarActionPill";
import { KpiRadarChartSvg } from "./KpiRadarChartSvg";
import { KpiRadarLegendBar } from "./KpiRadarLegendBar";
import { clampPct, computeAveragePct, formatTargetDelta } from "./kpiRadarGeometry";

interface ErpKpiRadarCardProps {
  title: string;
  radar: DashboardKpiRadarDto;
  className?: string;
}

/**
 * 5-axis KPI Radar widget comparing actual performance against targets,
 * aligned with JapraERP's bento card geometry, typography, and semantic tokens.
 */
export function ErpKpiRadarCard({ title, radar, className }: ErpKpiRadarCardProps) {
  const [hoveredAxisKey, setHoveredAxisKey] = useState<string | null>(null);

  const hoveredAxis = hoveredAxisKey
    ? (radar.axes.find((axis) => axis.key === hoveredAxisKey) ?? null)
    : null;

  const totalAxes = radar.axes.length;
  const avgPct = computeAveragePct(radar.axes.map((axis) => axis.value_pct));
  const allOnTarget = radar.below_target_count === 0;
  const hoveredIsBelow = hoveredAxis
    ? clampPct(hoveredAxis.value_pct) < clampPct(hoveredAxis.target_pct)
    : false;

  return (
    <ErpBentoCard
      title={title}
      icon="audit"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        <ErpTonePill
          tone={allOnTarget ? "mint" : "peach"}
          className="px-2 tabular-nums"
        >
          {avgPct}%
        </ErpTonePill>
      }
      headerHref={radar.header_href}
      headerCta="View"
      justifyBetween
      className={className}
    >
      {/* Subtitle + compact legend strip */}
      <KpiRadarLegendBar subtitle={radar.subtitle} />

      {/* Radar chart + floating inspection pill on hover/focus */}
      <div className="relative my-2 flex flex-1 items-center justify-center">
        {hoveredAxis ? (
          <div
            role="status"
            className="pointer-events-none absolute -top-1 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong bg-[var(--glass-strong)] px-3 py-1 font-mono text-[10.5px] text-ink shadow-md backdrop-blur-md"
          >
            <span className="font-sans font-medium text-ink">{hoveredAxis.label}</span>
            <span className="text-muted">·</span>
            <span className="tabular-nums font-semibold">{clampPct(hoveredAxis.value_pct)}%</span>
            <span className="text-muted">vs {clampPct(hoveredAxis.target_pct)}%</span>
            <span
              className={`font-semibold tabular-nums ${
                hoveredIsBelow
                  ? "text-[var(--tint-ink-peach)]"
                  : "text-[var(--tint-ink-mint)]"
              }`}
            >
              ({formatTargetDelta(hoveredAxis.value_pct, hoveredAxis.target_pct)})
            </span>
          </div>
        ) : null}

        <KpiRadarChartSvg
          axes={radar.axes}
          activeAxisKey={hoveredAxisKey}
          onHoverAxis={setHoveredAxisKey}
        />
      </div>

      {/* Native bento action row matching ErpActionRowCard & ArApSummaryCard */}
      {radar.priority_action ? (
        <KpiRadarActionPill
          label={radar.priority_action.label}
          statusText={`${radar.below_target_count} of ${totalAxes} below target`}
          href={radar.priority_action.href}
        />
      ) : (
        <KpiRadarActionPill
          label={`All ${totalAxes} KPIs on target`}
          statusText="Meeting target baseline"
          href={radar.header_href}
          allOnTarget
        />
      )}
    </ErpBentoCard>
  );
}
