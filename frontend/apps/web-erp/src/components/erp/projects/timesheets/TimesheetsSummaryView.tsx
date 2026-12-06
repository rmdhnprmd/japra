"use client";

import type { ProjectTimesheetsSummaryResponse } from "@japra/api-contract";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface TimesheetsSummaryViewProps {
  summary: ProjectTimesheetsSummaryResponse | null;
}

export function TimesheetsSummaryView({ summary }: TimesheetsSummaryViewProps) {
  if (!summary) {
    return (
      <ErpStatusBox
        variant="dashed"
        message="Timesheets summary data is not available for the selected scope."
        className="rounded-2xl bg-surface p-6"
      />
    );
  }

  return (
    <div className="space-y-4">
      <ErpCallout tone="neutral" size="banner" className="rounded-2xl bg-surface-2/50">
        Read-only <strong className="text-ink">HR &amp; Payroll / Finance</strong> summary of{" "}
        <strong className="text-ink">APPROVED &amp; BILLED</strong> project hours. Draft, submitted, and
        rejected entries are excluded.
      </ErpCallout>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <ErpStatCard label="Approved Staff" value={String(summary.totals.staff_count)} />
        <ErpStatCard label="Total Approved Hours" value={`${summary.totals.total_approved_hours.toFixed(1)}h`} />
        <ErpStatCard label="Billable Hours" value={`${summary.totals.billable_hours.toFixed(1)}h`} />
        <ErpStatCard label="Billable Labor Value" value={formatIdr(summary.totals.billable_value)} />
      </div>

      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-3 text-left">Staff Member</th>
            <th className="px-4 py-3 text-left">Branch</th>
            <th className="px-4 py-3 text-right">Approved Sheets</th>
            <th className="px-4 py-3 text-right">Billable</th>
            <th className="px-4 py-3 text-right">Non-Billable</th>
            <th className="px-4 py-3 text-right">Total Hours</th>
            <th className="px-4 py-3 text-right">Est. Value</th>
          </tr>
        }
      >
        {summary.by_staff.length === 0 ? (
          <ErpTableEmptyRow colSpan={7} message="No approved timesheets available in this period." />
        ) : (
          summary.by_staff.map((row) => (
            <tr key={`${row.user_id}-${row.branch_id}`} className="hover:bg-surface-2/60">
              <td className="px-4 py-3 text-xs">
                <p className="font-medium text-ink">{row.worker_name}</p>
                <p className="text-[11px] text-muted">{row.worker_email ?? "Staff"}</p>
              </td>
              <td className="px-4 py-3 text-xs text-ink">{row.branch_name ?? "Branch"}</td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                {row.approved_timesheets_count}
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-positive">
                {row.billable_hours.toFixed(1)}h
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted">
                {row.non_billable_hours.toFixed(1)}h
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                {row.total_approved_hours.toFixed(1)}h
              </td>
              <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-ink">
                {formatIdr(row.billable_value)}
              </td>
            </tr>
          ))
        )}
      </ErpTableShell>
    </div>
  );
}
