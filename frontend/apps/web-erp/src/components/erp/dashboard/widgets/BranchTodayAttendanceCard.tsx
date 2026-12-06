"use client";

import type { DashboardBranchAttendanceDto } from "@japra/api-contract";
import { ErpLegendDot } from "../../shared/ui/ErpLegendDot";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpSegmentedBar } from "./ErpSegmentedHealthBar";

export function BranchTodayAttendanceCard({
  attendance,
}: {
  attendance: DashboardBranchAttendanceDto;
}) {
  const checkedIn = attendance.present_count + attendance.late_count + attendance.half_day_count;
  const away = attendance.on_leave_count + attendance.sick_count;
  const totalTracked = Math.max(
    1,
    checkedIn + away + attendance.absent_count,
  );

  const segments = [
    { key: "present", count: attendance.present_count + attendance.half_day_count, color: "var(--erp-lime)" },
    { key: "late", count: attendance.late_count, color: "var(--erp-tangerine)" },
    { key: "away", count: away, color: "var(--erp-sky)" },
    { key: "absent", count: attendance.absent_count, color: "var(--erp-coral)" },
  ].filter((s) => s.count > 0);

  return (
    <ErpBentoCard
      title="Today's Attendance"
      subtitle={`${attendance.scheduled_shifts_count > 0 ? `${attendance.scheduled_shifts_count} scheduled` : `${attendance.active_staff_count} active staff`}`}
      icon="hr"
      iconToneClass="bg-tint-lavender text-[var(--tint-ink-lavender)]"
      badge={
        attendance.pending_leave_requests_count > 0 ? (
          <ErpTonePill tone="peach" className="px-2 tabular-nums">
            {attendance.pending_leave_requests_count} leave req
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="mint" className="px-2 tabular-nums">
            {attendance.attendance_rate_pct.toFixed(0)}%
          </ErpTonePill>
        )
      }
      headerHref="/hr/attendance"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-ink">
              {checkedIn}
              <span className="ml-1 text-[13px] font-normal text-muted">
                / {attendance.scheduled_shifts_count || attendance.active_staff_count}
              </span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-muted">
              {attendance.attendance_rate_pct.toFixed(1)}% checked in
            </span>
          </div>

          <ErpSegmentedBar
            ariaLabel="Today's attendance breakdown"
            items={segments.map((seg) => ({
              key: seg.key,
              widthPct: Math.max(4, (seg.count / totalTracked) * 100),
              color: seg.color,
            }))}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            {
              label: "Present",
              color: "var(--erp-lime)",
              value: attendance.present_count + attendance.half_day_count,
            },
            { label: "Late", color: "var(--erp-tangerine)", value: attendance.late_count },
            { label: "Leave / Sick", color: "var(--erp-sky)", value: away },
            { label: "Absent", color: "var(--erp-coral)", value: attendance.absent_count },
          ].map((tile) => (
            <div
              key={tile.label}
              className="flex items-center justify-between rounded-[12px] bg-surface-2/35 px-3 py-2"
            >
              <span className="flex items-center gap-1.5 text-[12px] text-muted">
                <ErpLegendDot color={tile.color} className="size-1.5" />
                {tile.label}
              </span>
              <span className="font-mono text-[12.5px] font-semibold tabular-nums text-ink">
                {tile.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </ErpBentoCard>
  );
}
