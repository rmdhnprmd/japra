import type { PosShiftDto } from "@japra/api-contract";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface PosShiftsTableProps {
  shifts: PosShiftDto[];
}

/**
 * Displays cashier shift close totals and variance history.
 */
export function PosShiftsTable({ shifts }: PosShiftsTableProps) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-sm font-semibold text-ink">
        Cashier Shift History ({shifts.length})
      </h2>
      <ErpTableShell
        isEmpty={shifts.length === 0}
        emptyMessage="No cashier shifts recorded yet."
        head={
          <tr>
            <th className="px-4 py-2.5">Shift</th>
            <th className="px-4 py-2.5">Cashier / Mode</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5 text-right">Expected</th>
            <th className="px-4 py-2.5 text-right">Actual</th>
            <th className="px-4 py-2.5 text-right">Variance</th>
          </tr>
        }
      >
        {shifts.map((s) => (
          <tr key={s.id}>
            <td className="px-4 py-2.5 font-mono text-ink">
              {s.shift_number} · <span className="text-muted">{s.device_name ?? ""}</span>
            </td>
            <td className="px-4 py-2.5 text-ink">
              {s.cashier_name ?? "—"}
              {s.is_cover_shift ? (
                <ErpStatusBadge tone="peach" mono={false} className="ml-1.5 px-1.5">
                  Cover 12h
                </ErpStatusBadge>
              ) : null}
            </td>
            <td className="px-4 py-2.5 text-[11px] font-medium text-ink">
              {formatEnumLabel(s.status)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {formatIdr(s.expected_closing_cash ?? 0)}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {s.actual_closing_cash !== null && s.actual_closing_cash !== undefined
                ? formatIdr(s.actual_closing_cash)
                : "—"}
            </td>
            <td className="px-4 py-2.5 text-right font-mono tabular-nums">
              {s.closing_cash_variance !== null && s.closing_cash_variance !== undefined
                ? formatIdr(s.closing_cash_variance)
                : "—"}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </section>
  );
}
