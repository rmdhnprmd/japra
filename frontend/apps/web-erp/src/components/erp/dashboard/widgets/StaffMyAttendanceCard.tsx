"use client";

import type { DashboardStaffAttendanceDto } from "@japra/api-contract";
import { ErpProgressBar } from "../../shared/ui/ErpProgressBar";
import { ErpStatusBadge } from "../../shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "../../shared/utils/erpStatusTone";
import { ErpBentoCard } from "./ErpBentoCard";
import { ErpTonePill } from "./ErpPills";
import { ErpQueueEmpty } from "./ErpQueuePrimitives";

const ATTENDANCE_TONE_OVERRIDES = {
  HALF_DAY: "warning",
  LEAVE: "sky",
  SICK: "sky",
  ABSENT: "danger",
} as const;

function formatClockTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function StaffMyAttendanceCard({
  attendance,
}: {
  attendance: DashboardStaffAttendanceDto;
}) {
  const leavePct =
    attendance.leave_quota > 0
      ? Math.min(100, (attendance.leave_used / attendance.leave_quota) * 100)
      : 0;

  return (
    <ErpBentoCard
      title="My Shift & Attendance"
      subtitle={attendance.position_title ? `${attendance.position_title} · ${attendance.date}` : attendance.date}
      icon="hr"
      iconToneClass="bg-tint-mint text-[var(--tint-ink-mint)]"
      badge={
        attendance.attendance ? (
          <ErpTonePill
            tone={attendance.attendance.status === "PRESENT" ? "mint" : "peach"}
            className="px-2"
          >
            {attendance.attendance.status.replace("_", " ")}
          </ErpTonePill>
        ) : (
          <ErpTonePill tone="lavender" className="px-2">
            Not clocked in
          </ErpTonePill>
        )
      }
      headerHref="/hr/attendance"
      justifyBetween
    >
      <div className="mt-4 flex flex-1 flex-col justify-between gap-3.5">
        {!attendance.has_employee_profile ? (
          <ErpQueueEmpty message="Your account is not linked to an employee profile yet." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-[14px] border border-line bg-surface-2/40 px-3 py-2.5">
                <p className="text-[11px] text-muted">Today&apos;s Shift</p>
                <p className="mt-1 truncate text-[14px] font-semibold text-ink">
                  {attendance.shift ? attendance.shift.shift_name : "Unscheduled"}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-muted">
                  {attendance.shift
                    ? `${attendance.shift.start_time} – ${attendance.shift.end_time}`
                    : "No shift assigned"}
                </p>
              </div>

              <div className="rounded-[14px] border border-line bg-surface-2/40 px-3 py-2.5">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[11px] text-muted">Clock Log</p>
                  {attendance.attendance ? (
                    <ErpStatusBadge
                      tone={resolveErpStatusTone(
                        attendance.attendance.status,
                        ATTENDANCE_TONE_OVERRIDES,
                      )}
                      className="px-1.5 text-[10px]"
                    >
                      {attendance.attendance.is_verified ? "Verified" : "Unverified"}
                    </ErpStatusBadge>
                  ) : null}
                </div>
                <p className="mt-1 font-mono text-[14px] font-semibold tabular-nums text-ink">
                  {formatClockTime(attendance.attendance?.clock_in_at ?? null)}
                  <span className="mx-1 text-muted">→</span>
                  {formatClockTime(attendance.attendance?.clock_out_at ?? null)}
                </p>
                <p className="font-mono text-[11px] text-muted">In · Out</p>
              </div>
            </div>

            <div className="rounded-[14px] border border-line bg-surface-2/35 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-medium text-ink">Annual Leave Balance</span>
                <span className="font-mono text-[12px] font-semibold tabular-nums text-ink">
                  {attendance.leave_remaining}d left
                  <span className="ml-1 font-normal text-muted">
                    ({attendance.leave_used}/{attendance.leave_quota}d used)
                  </span>
                </span>
              </div>
              <ErpProgressBar
                value={leavePct}
                minVisiblePercent={4}
                height="xs"
                trackTone="heatmap"
                barColor="var(--erp-sky)"
                hideEmptyFill
                barClassName="duration-500 ease-out"
                className="mt-2"
              />
              {attendance.pending_leave_requests_count > 0 ? (
                <p className="mt-1.5 font-mono text-[10.5px] text-muted">
                  {attendance.pending_leave_requests_count} pending leave request
                  {attendance.pending_leave_requests_count > 1 ? "s" : ""} awaiting approval
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    </ErpBentoCard>
  );
}
