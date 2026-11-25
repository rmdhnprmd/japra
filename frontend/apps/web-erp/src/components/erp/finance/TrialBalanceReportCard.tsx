import type { TrialBalanceReportDto } from "@japra/api-contract";
import { formatIdr } from "@/lib/workspace/formatters";

interface TrialBalanceReportCardProps {
  report: TrialBalanceReportDto;
}

export function TrialBalanceReportCard({ report }: TrialBalanceReportCardProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap justify-between gap-2 text-xs">
        <span className="font-semibold text-ink">
          {report.branch_name} ({report.view_scope})
        </span>
        <span className="font-mono text-muted">
          {report.elimination_applied
            ? `Interbranch Eliminated (${report.eliminated_interbranch_accounts.length})`
            : "Branch Scope"}{" "}
          · Balanced: {report.totals.is_balanced ? "YES" : "NO"}
        </span>
      </div>
      <table className="w-full text-left text-xs">
        <thead className="border-b border-line font-mono text-[10.5px] uppercase text-muted">
          <tr>
            <th className="py-2">Code</th>
            <th className="py-2">Account</th>
            <th className="py-2 text-right">Debit</th>
            <th className="py-2 text-right">Credit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line font-mono text-[11px]">
          {report.rows.map((r) => (
            <tr key={r.coa_id}>
              <td className="py-2 text-accent">{r.code}</td>
              <td className="py-2 font-sans text-ink">{r.name}</td>
              <td className="py-2 text-right">{formatIdr(r.debit)}</td>
              <td className="py-2 text-right">{formatIdr(r.credit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
