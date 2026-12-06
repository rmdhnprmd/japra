"use client";

import type { AssetMaintenanceScheduleRecord } from "@japra/api-contract";
import { CalendarPlus } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";

interface MaintenanceSchedulesTableProps {
  schedules: AssetMaintenanceScheduleRecord[];
  canManage: boolean;
  submitting: boolean;
  onOpenNewSchedule: () => void;
  onToggleSchedule: (s: AssetMaintenanceScheduleRecord) => void;
}

export function MaintenanceSchedulesTable({
  schedules,
  canManage,
  submitting,
  onOpenNewSchedule,
  onToggleSchedule,
}: MaintenanceSchedulesTableProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Preventive Maintenance Schedules</h3>
        {canManage ? (
          <ErpButton type="button" variant="secondary" size="sm" onClick={onOpenNewSchedule}>
            <CalendarPlus className="size-3.5" aria-hidden /> Add Schedule
          </ErpButton>
        ) : null}
      </div>
      <ErpTableShell
        minWidthClassName="min-w-[700px]"
        head={
          <tr>
            <th className="px-4 py-2.5">Schedule</th>
            <th className="px-4 py-2.5">Asset</th>
            <th className="px-4 py-2.5">Interval</th>
            <th className="px-4 py-2.5">Next Due</th>
            <th className="px-4 py-2.5 text-right">Est. Cost</th>
            <th className="px-4 py-2.5 text-right">Status</th>
          </tr>
        }
      >
        {schedules.length === 0 ? (
          <ErpTableEmptyRow colSpan={6} message="No preventive maintenance schedules configured." />
        ) : (
          schedules.map((s) => (
            <tr key={s.id} className="hover:bg-bg/70">
              <td className="px-4 py-3">
                <p className="font-mono font-semibold text-ink">{s.schedule_code}</p>
                <p className="text-muted">{s.title}</p>
              </td>
              <td className="px-4 py-3">
                {s.asset_code} · {s.asset_name}
              </td>
              <td className="px-4 py-3">Every {s.interval_days} days</td>
              <td className="px-4 py-3">
                <span className={s.is_overdue ? "font-semibold text-danger-ink" : "text-ink"}>
                  {formatDateId(s.next_due_date)}
                  {s.is_overdue ? " (Overdue)" : ""}
                </span>
              </td>
              <td className="px-4 py-3 text-right font-mono">{formatIdr(s.estimated_cost)}</td>
              <td className="px-4 py-3 text-right">
                {canManage ? (
                  <ErpButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={submitting}
                    onClick={() => onToggleSchedule(s)}
                  >
                    {s.status}
                  </ErpButton>
                ) : (
                  <span className="font-mono text-[11px] text-muted">{s.status}</span>
                )}
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
