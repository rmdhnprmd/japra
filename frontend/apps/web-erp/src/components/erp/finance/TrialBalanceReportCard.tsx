import type { TrialBalanceReportDto } from "@japra/api-contract";
import { ErpTableShell } from "@/components/erp/shared/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface TrialBalanceReportCardProps {
  report: TrialBalanceReportDto;
}

export function TrialBalanceReportCard({ report }: TrialBalanceReportCardProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 text-xs">
        <span className="font-semibold text-ink">
          {report.branch_name} ({report.view_scope})
        </span>
        <span className="font-mono text-[11px] text-muted">
          {report.elimination_applied
            ? `Interbranch Eliminated (${report.eliminated_interbranch_accounts.length})`
            : "Branch Scope"}{" "}
          · Balanced: {report.totals.is_balanced ? "YES" : "NO"}
        </span>
      </div>
      <ErpTableShell
        className="rounded-none border-0"
        head={
          <tr>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">Account</th>
            <th className="px-4 py-3 text-right">Debit</th>
            <th className="px-4 py-3 text-right">Credit</th>
          </tr>
        }
      >
        {report.rows.map((r) => (
          <tr key={r.coa_id} className="hover:bg-surface-2/40">
            <td className="px-4 py-2.5 font-mono font-semibold text-accent">{r.code}</td>
            <td className="px-4 py-2.5 text-ink">{r.name}</td>
            <td
              className={`px-4 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                r.debit > 0 ? "text-ink" : "text-muted"
              }`}
            >
              {formatIdr(r.debit)}
            </td>
            <td
              className={`px-4 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                r.credit > 0 ? "text-ink" : "text-muted"
              }`}
            >
              {formatIdr(r.credit)}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </div>
  );
}