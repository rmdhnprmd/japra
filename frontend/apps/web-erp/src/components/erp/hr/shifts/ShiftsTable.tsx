import type { HrWorkShiftDto } from "@japra/api-contract";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";

interface ShiftsTableProps {
  shifts: HrWorkShiftDto[];
}

export function ShiftsTable({ shifts }: ShiftsTableProps) {
  return (
    <ErpTableShell
      isEmpty={shifts.length === 0}
      emptyMessage="No shift schedules assigned yet."
      head={
        <tr>
          <th className="px-4 py-3">Date</th>
          <th className="px-4 py-3">Employee</th>
          <th className="px-4 py-3">Shift</th>
          <th className="px-4 py-3">Hours</th>
          <th className="px-4 py-3">Created By</th>
        </tr>
      }
    >
      {shifts.map((s) => (
        <tr key={s.id}>
          <td className="px-4 py-3 font-mono text-ink">{s.shift_date}</td>
          <td className="px-4 py-3">
            <p className="font-semibold text-ink">{s.employee_name ?? s.employee_id}</p>
            <p className="font-mono text-[10.5px] text-muted">{s.employee_code}</p>
          </td>
          <td className="px-4 py-3 font-medium text-ink">{s.shift_name}</td>
          <td className="px-4 py-3 font-mono text-ink">
            {s.start_time} – {s.end_time}
          </td>
          <td className="px-4 py-3 text-muted">{s.created_by_name ?? "-"}</td>
        </tr>
      ))}
    </ErpTableShell>
  );
}
