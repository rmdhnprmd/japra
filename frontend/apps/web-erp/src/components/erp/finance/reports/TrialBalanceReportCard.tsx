import type { TrialBalanceReportDto } from "@japra/api-contract";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface TrialBalanceReportCardProps {
  report: TrialBalanceReportDto;
}

export function TrialBalanceReportCard({ report }: TrialBalanceReportCardProps) {
  const scopeLabel = formatEnumLabel(report.view_scope);
  const title = report.branch_name.toLowerCase().includes(scopeLabel.toLowerCase())
    ? report.branch_name
    : `${report.branch_name} (${scopeLabel})`;

  return (
    <ErpFormSectionCard
      title={title}
      headerBorder={false}
      className="space-y-3"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-muted">
            {report.elimination_applied
              ? `Interbranch Eliminated (${report.eliminated_interbranch_accounts.length})`
              : "Branch Scope"}
          </span>
          <ErpStatusBadge tone={report.totals.is_balanced ? "mint" : "danger"} mono={false}>
            {report.totals.is_balanced ? "Balanced" : "Unbalanced"}
          </ErpStatusBadge>
        </div>
      }
    >
      <ErpTableShell
        className="rounded-xl"
        head={
          <tr>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">Account</th>
            <th className="px-4 py-3 text-right">Debit</th>
            <th className="px-4 py-3 text-right">Credit</th>
          </tr>
        }
        footClassName="border-t border-line-strong bg-surface-2/60 font-semibold text-ink"
        foot={
          <tr>
            <td colSpan={2} className="px-4 py-3 text-xs uppercase tracking-wide">
              Totals
            </td>
            <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-ink">
              {formatIdr(report.totals.debit)}
            </td>
            <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-ink">
              {formatIdr(report.totals.credit)}
            </td>
          </tr>
        }
      >
        {report.rows.length === 0 ? (
          <ErpTableEmptyRow
            colSpan={4}
            message="No posted trial balance entries found for this filter."
          />
        ) : (
          report.rows.map((r) => (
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
          ))
        )}
      </ErpTableShell>
    </ErpFormSectionCard>
  );
}