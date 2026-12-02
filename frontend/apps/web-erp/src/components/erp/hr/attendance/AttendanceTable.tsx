"use client";

import type { HrAttendanceDto } from "@japra/api-contract";
import { CheckCircle2 } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface AttendanceTableProps {
  records: HrAttendanceDto[];
  canManage: boolean;
  submitting: boolean;
  onVerify: (attendanceId: string) => void;
}

export function AttendanceTable({
  records,
  canManage,
  submitting,
  onVerify,
}: AttendanceTableProps) {
  return (
    <ErpTableShell
      isEmpty={records.length === 0}
      emptyMessage="No attendance records found."
      head={
        <tr>
          <th className="px-4 py-3">Date</th>
          <th className="px-4 py-3">Employee</th>
          <th className="px-4 py-3">Status &amp; Overtime</th>
          <th className="px-4 py-3">Verification</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      }
    >
      {records.map((rec) => (
        <tr key={rec.id}>
          <td className="px-4 py-3 font-mono text-ink">{rec.attendance_date}</td>
          <td className="px-4 py-3">
            <p className="font-semibold text-ink">{rec.employee_name ?? rec.employee_id}</p>
            <p className="font-mono text-[10.5px] text-muted">{rec.employee_code}</p>
          </td>
          <td className="px-4 py-3">
            <ErpStatusBadge tone="surface" shape="rounded" mono={false} className="px-2 text-[10.5px]">
              {formatEnumLabel(rec.status)}
            </ErpStatusBadge>
            <span className="ml-2 font-mono text-muted">OT {rec.overtime_hours}h</span>
          </td>
          <td className="px-4 py-3 text-muted">
            {rec.verified_at ? (
              <span className="font-mono text-positive">
                Verified ({rec.verified_by_name ?? "-"})
              </span>
            ) : (
              <span className="font-mono text-warning">Pending Verification</span>
            )}
          </td>
          <td className="px-4 py-3 text-right">
            {canManage && !rec.verified_at ? (
              <ErpButton
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => onVerify(rec.id)}
                className="border-positive/50 px-2.5 py-1 text-[11px] font-semibold text-positive"
              >
                <CheckCircle2 className="size-3" aria-hidden />
                <span>Verify</span>
              </ErpButton>
            ) : null}
          </td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
