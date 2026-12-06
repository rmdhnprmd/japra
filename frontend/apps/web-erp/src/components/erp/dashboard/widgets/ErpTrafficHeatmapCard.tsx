"use client";

import type {
  DashboardTrafficHeatmapCellDto,
  DashboardTrafficHeatmapDto,
} from "@japra/api-contract";
import { useMemo, useState } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";

interface ErpTrafficHeatmapCardProps {
  heatmap: DashboardTrafficHeatmapDto;
  title?: string;
  headerHref?: string;
  className?: string;
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const LEVEL_COLORS = [
  "var(--erp-heatmap-empty)",
  "var(--erp-heatmap-l1)",
  "var(--erp-heatmap-l2)",
  "var(--erp-heatmap-l3)",
  "var(--erp-heatmap-l4)",
] as const;

function resolveIntensityLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || maxCount <= 0) return 0;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

function formatHourPad(hour: number): string {
  return String(hour).padStart(2, "0");
}

/**
 * 7x14 POS Traffic Heatmap widget (Mon–Sun x 08:00–21:59) using soft neutral zero cells
 * and stepped JapraERP lime intensity tiles, aligned with ErpBentoCard tokens.
 */
export function ErpTrafficHeatmapCard({
  heatmap,
  title = "POS Traffic Heatmap",
  headerHref = "/pos",
  className,
}: ErpTrafficHeatmapCardProps) {
  const [activeCellKey, setActiveCellKey] = useState<string | null>(null);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = heatmap.start_hour; h <= heatmap.end_hour; h += 1) {
      list.push(h);
    }
    return list;
  }, [heatmap.start_hour, heatmap.end_hour]);

  const cellMap = useMemo(() => {
    const map = new Map<string, DashboardTrafficHeatmapCellDto>();
    for (const cell of heatmap.cells) {
      map.set(`${cell.day_index}:${cell.hour}`, cell);
    }
    return map;
  }, [heatmap.cells]);

  const activeCell = activeCellKey ? (cellMap.get(activeCellKey) ?? null) : null;
  const hasTraffic = heatmap.total_transactions > 0;

  return (
    <ErpBentoCard
      title={title}
      subtitle={`POS transactions per hour · Last ${heatmap.window_weeks} weeks`}
      icon="clock"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      justifyBetween
      className={className}
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          {heatmap.peak ? (
            <ErpTonePill tone="peach" className="px-2.5 tabular-nums">
              Peak: {heatmap.peak.day_label} {heatmap.peak.hour_range}
            </ErpTonePill>
          ) : (
            <ErpStatusBadge
              tone="surface"
              className="shrink-0 border-line px-2.5 text-[10.5px] font-medium text-muted"
            >
              No POS traffic
            </ErpStatusBadge>
          )}
          {headerHref ? (
            <ErpLinkButton
              href={headerHref}
              variant="surface"
              size="xs"
              rounded="full"
              className="shrink-0 whitespace-nowrap px-3 py-1"
            >
              View
            </ErpLinkButton>
          ) : null}
        </div>
      }
    >
      <div className="relative mt-4 flex-1">
        {activeCell ? (
          <div
            role="status"
            className="pointer-events-none absolute -top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-line-strong bg-[var(--glass-strong)] px-3 py-1 font-mono text-[10.5px] text-ink shadow-md backdrop-blur-md"
          >
            <span className="font-sans font-medium text-ink">
              {DAY_LABELS[activeCell.day_index] ?? "Day"}
            </span>
            <span className="text-muted">·</span>
            <span className="tabular-nums">
              {formatHourPad(activeCell.hour)}:00–{formatHourPad(activeCell.hour + 1)}:00
            </span>
            <span className="text-muted">·</span>
            {activeCell.count > 0 ? (
              <>
                <span className="font-semibold tabular-nums">{activeCell.count} tx</span>
                <span className="text-muted">·</span>
                <span className="tabular-nums text-[var(--tint-ink-mint)]">
                  {formatIdr(activeCell.revenue)}
                </span>
              </>
            ) : (
              <span className="text-muted">No transactions</span>
            )}
          </div>
        ) : null}

        <div className="overflow-x-auto pb-1">
          <div
            className="mx-auto min-w-[400px] max-w-[560px]"
            role="grid"
            aria-label={`${title} (${heatmap.window_weeks} weeks, ${heatmap.timezone})`}
          >
            <div className="space-y-1.5">
              {DAY_LABELS.map((dayLabel, dayIndex) => {
                const isRowActive = activeCell?.day_index === dayIndex;
                return (
                  <div
                    key={dayLabel}
                    role="row"
                    className="grid items-center gap-1.5"
                    style={{
                      gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(0, 1fr))`,
                    }}
                  >
                    <span
                      role="rowheader"
                      className={`select-none text-[11.5px] font-medium transition-colors ${
                        isRowActive ? "text-ink" : "text-muted"
                      }`}
                    >
                      {dayLabel}
                    </span>

                    {hours.map((hour) => {
                      const key = `${dayIndex}:${hour}`;
                      const cell = cellMap.get(key) ?? {
                        day_index: dayIndex,
                        hour,
                        count: 0,
                        revenue: 0,
                      };
                      const level = resolveIntensityLevel(cell.count, heatmap.max_cell_count);
                      const isActive = activeCellKey === key;
                      const isPeak =
                        heatmap.peak !== null &&
                        heatmap.peak.day_index === dayIndex &&
                        heatmap.peak.hour === hour;
                      const fill = LEVEL_COLORS[level];

                      return (
                        <button
                          key={key}
                          type="button"
                          role="gridcell"
                          aria-label={`${dayLabel} ${formatHourPad(hour)}:00 to ${formatHourPad(hour + 1)}:00, ${cell.count} transactions${cell.count > 0 ? `, ${formatIdr(cell.revenue)}` : ""}`}
                          onMouseEnter={() => setActiveCellKey(key)}
                          onMouseLeave={() => setActiveCellKey(null)}
                          onFocus={() => setActiveCellKey(key)}
                          onBlur={() => setActiveCellKey(null)}
                          style={{ backgroundColor: fill }}
                          className={`aspect-square w-full rounded-[7px] transition-all duration-150 ease-out focus-visible:z-10 ${
                            isActive
                              ? "z-10 scale-[1.08] ring-2 ring-[var(--text)]/30"
                              : activeCellKey !== null
                                ? "opacity-75"
                                : ""
                          } ${
                            isPeak && !isActive
                              ? "ring-1 ring-[var(--erp-lime-ink)]/30"
                              : ""
                          }`}
                        />
                      );
                    })}
                  </div>
                );
              })}

              {/* Hour axis ticks (even hours: 08, 10, 12, 14, 16, 18, 20) */}
              <div
                className="grid items-center gap-1.5 pt-1"
                style={{
                  gridTemplateColumns: `2.25rem repeat(${hours.length}, minmax(0, 1fr))`,
                }}
                aria-hidden
              >
                <span />
                {hours.map((hour) => {
                  const isColActive = activeCell?.hour === hour;
                  const showTick = hour % 2 === 0 || isColActive;
                  return (
                    <span
                      key={hour}
                      className={`text-center font-mono text-[10px] tabular-nums transition-colors ${
                        isColActive
                          ? "font-semibold text-ink"
                          : showTick
                            ? "text-muted"
                            : "text-transparent"
                      }`}
                    >
                      {formatHourPad(hour)}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {!hasTraffic ? (
          <p className="mt-2 text-center font-mono text-[11px] text-muted">
            No POS sales in the last {heatmap.window_weeks} weeks.
          </p>
        ) : null}
      </div>

      {/* Footer scale legend + total transaction summary */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-muted">Quiet</span>
          {LEVEL_COLORS.map((color, idx) => (
            <span
              key={color}
              className="size-3.5 rounded-[4px]"
              style={{ backgroundColor: color }}
              title={idx === 0 ? "0 transactions" : undefined}
              aria-hidden
            />
          ))}
          <span className="text-[11px] text-muted">Busy</span>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-muted">
          {heatmap.total_transactions.toLocaleString("id-ID")} tx · {heatmap.timezone}
        </span>
      </div>
    </ErpBentoCard>
  );
}
