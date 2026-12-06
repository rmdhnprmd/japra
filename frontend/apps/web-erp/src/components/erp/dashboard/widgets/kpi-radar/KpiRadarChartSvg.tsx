"use client";

import type { DashboardKpiRadarAxisDto } from "@japra/api-contract";
import {
  buildRingPolygon,
  clampPct,
  pointsToPolygon,
  radarLabelAnchor,
  radarPoint,
} from "./kpiRadarGeometry";

interface KpiRadarChartSvgProps {
  axes: DashboardKpiRadarAxisDto[];
  activeAxisKey: string | null;
  onHoverAxis: (key: string | null) => void;
}

const CX = 170;
const CY = 122;
const RADIUS = 72;
const LABEL_RADIUS = 94;
const RINGS = [25, 50, 75, 100] as const;

/**
 * Precision 5-axis SVG KPI radar using JapraERP's restrained accent surface,
 * crisp dashed target baseline, monospace tabular readouts, and per-axis hover inspection.
 */
export function KpiRadarChartSvg({
  axes,
  activeAxisKey,
  onHoverAxis,
}: KpiRadarChartSvgProps) {
  const total = axes.length;
  if (total < 3) return null;

  const actualPoints = axes.map((axis, idx) =>
    radarPoint(CX, CY, RADIUS, axis.value_pct, idx, total),
  );
  const targetPoints = axes.map((axis, idx) =>
    radarPoint(CX, CY, RADIUS, axis.target_pct, idx, total),
  );
  const outerPoints = axes.map((_, idx) => radarPoint(CX, CY, RADIUS, 100, idx, total));

  return (
    <svg
      viewBox="0 0 340 242"
      className="mx-auto w-full max-w-[344px] select-none overflow-visible"
      role="img"
      aria-label="5-axis KPI radar chart compared against target"
    >
      {/* Architectural concentric polygon grid */}
      {RINGS.map((ringPct) => {
        const isOuter = ringPct === 100;
        return (
          <polygon
            key={ringPct}
            points={buildRingPolygon(CX, CY, RADIUS, ringPct, total)}
            fill={isOuter ? "var(--surface-2)" : "none"}
            fillOpacity={isOuter ? 0.32 : 0}
            stroke={isOuter ? "var(--border-strong)" : "var(--border)"}
            strokeWidth={isOuter ? 1 : 0.75}
            strokeOpacity={isOuter ? 0.85 : 0.9}
          />
        );
      })}

      {/* Subtle center origin point */}
      <circle cx={CX} cy={CY} r={1.75} fill="var(--border-strong)" />

      {/* Radial axis spokes */}
      {outerPoints.map((pt, idx) => {
        const axis = axes[idx];
        const isHovered = activeAxisKey === axis.key;
        const isBelowTarget = clampPct(axis.value_pct) < clampPct(axis.target_pct);
        return (
          <line
            key={axis.key}
            x1={CX}
            y1={CY}
            x2={pt.x}
            y2={pt.y}
            stroke={
              isHovered
                ? isBelowTarget
                  ? "var(--erp-tangerine)"
                  : "var(--accent)"
                : "var(--border)"
            }
            strokeWidth={isHovered ? 1.4 : 0.75}
            strokeOpacity={isHovered ? 0.9 : 0.85}
            className="transition-colors duration-150"
          />
        );
      })}

      {/* Dashed target baseline polygon */}
      <polygon
        points={pointsToPolygon(targetPoints)}
        fill="none"
        stroke="var(--text)"
        strokeWidth={1.2}
        strokeDasharray="3.5 3"
        strokeOpacity={0.34}
        strokeLinejoin="round"
      />

      {/* Restrained actual performance polygon */}
      <polygon
        points={pointsToPolygon(actualPoints)}
        fill="var(--accent)"
        fillOpacity={0.14}
        stroke="var(--accent)"
        strokeWidth={1.75}
        strokeLinejoin="round"
      />

      {/* Vertex markers, hover gap connector, and monospace axis readouts */}
      {axes.map((axis, idx) => {
        const pt = actualPoints[idx];
        const targetPt = targetPoints[idx];
        const anchor = radarLabelAnchor(CX, CY, LABEL_RADIUS, idx, total);
        const value = clampPct(axis.value_pct);
        const target = clampPct(axis.target_pct);
        const isBelowTarget = value < target;
        const isHovered = activeAxisKey === axis.key;
        const dotColor = isBelowTarget ? "var(--erp-tangerine)" : "var(--erp-lime)";
        const valueColor = isBelowTarget ? "var(--tint-ink-peach)" : "var(--text)";

        return (
          <g
            key={axis.key}
            className="cursor-pointer outline-none transition-opacity duration-150"
            opacity={activeAxisKey && !isHovered ? 0.42 : 1}
            onMouseEnter={() => onHoverAxis(axis.key)}
            onMouseLeave={() => onHoverAxis(null)}
            onFocus={() => onHoverAxis(axis.key)}
            onBlur={() => onHoverAxis(null)}
            onClick={() => onHoverAxis(isHovered ? null : axis.key)}
            tabIndex={0}
            aria-label={`${axis.label}: ${value}% versus ${target}% target`}
          >
            {/* Generous hit target for pointer/touch hover */}
            <circle cx={pt.x} cy={pt.y} r={14} fill="transparent" />

            {/* On hover: highlight delta between actual and target point */}
            {isHovered ? (
              <>
                <line
                  x1={pt.x}
                  y1={pt.y}
                  x2={targetPt.x}
                  y2={targetPt.y}
                  stroke={dotColor}
                  strokeWidth={1.75}
                  strokeDasharray="2.5 2.5"
                />
                <circle
                  cx={targetPt.x}
                  cy={targetPt.y}
                  r={3}
                  fill="var(--surface)"
                  stroke="var(--text)"
                  strokeWidth={1.4}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={8}
                  fill={dotColor}
                  fillOpacity={0.18}
                />
              </>
            ) : null}

            {/* Crisp vertex marker */}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={isHovered ? 4.5 : 3.5}
              fill={dotColor}
              stroke="var(--surface)"
              strokeWidth={1.75}
              className="transition-all duration-150"
            />

            {/* Axis label */}
            <text
              x={anchor.x}
              y={anchor.y - 4.5}
              textAnchor={anchor.textAnchor}
              fill={isHovered ? "var(--text)" : "var(--muted)"}
              fontSize={10.5}
              fontWeight={isHovered ? 600 : 500}
              className="transition-colors duration-150"
            >
              {axis.label}
            </text>

            {/* Monospace tabular value matching sibling charts */}
            <text
              x={anchor.x}
              y={anchor.y + 11}
              textAnchor={anchor.textAnchor}
              fill={valueColor}
              fontSize={12}
              fontWeight={600}
              fontFamily="var(--font-mono)"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {value}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}
