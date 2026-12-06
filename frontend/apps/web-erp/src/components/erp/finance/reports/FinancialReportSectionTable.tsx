import type { FinancialReportAccountRow } from "@japra/api-contract";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";

interface FinancialReportSectionTableProps {
  title: string;
  rows: FinancialReportAccountRow[];
  totalLabel: string;
  totalAmount: number;
  amountKey: "amount" | "balance";
  emptyMessage?: string;
  extraFooterRows?: Array<{
    label: string;
    amount: number;
    amountClassName?: string;
  }>;
}

export function FinancialReportSectionTable({
  title,
  rows,
  totalLabel,
  totalAmount,
  amountKey,
  emptyMessage = "No posted account balances in this section.",
  extraFooterRows,
}: FinancialReportSectionTableProps) {
  return (
    <ErpFormSectionCard title={title} headerBorder={false} className="space-y-3">
      <ErpTableShell
        className="rounded-xl"
        head={
          <tr>
            <th className="px-4 py-3">Code</th>
            <th className="px-4 py-3">Account</th>
            <th className="px-4 py-3 text-right">Amount</th>
          </tr>
        }
        footClassName="border-t border-line-strong bg-surface-2/60 font-semibold text-ink"
        foot={
          <>
            <tr>
              <td colSpan={2} className="px-4 py-2.5 text-xs">
                {totalLabel}
              </td>
              <td
                className={`px-4 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                  totalAmount < 0 ? "text-danger-ink" : "text-ink"
                }`}
              >
                {formatIdr(totalAmount)}
              </td>
            </tr>
            {extraFooterRows?.map((extra) => (
              <tr key={extra.label} className="border-t border-line">
                <td colSpan={2} className="px-4 py-2.5 text-xs">
                  {extra.label}
                </td>
                <td
                  className={`px-4 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                    extra.amountClassName ?? (extra.amount < 0 ? "text-danger-ink" : "text-ink")
                  }`}
                >
                  {formatIdr(extra.amount)}
                </td>
              </tr>
            ))}
          </>
        }
      >
        {rows.length === 0 ? (
          <ErpTableEmptyRow colSpan={3} message={emptyMessage} />
        ) : (
          rows.map((row) => {
            const value = row[amountKey] ?? row.net_balance;
            return (
              <tr key={row.coa_id} className="hover:bg-surface-2/40">
                <td className="px-4 py-2.5 font-mono font-semibold text-accent">
                  {row.code}
                </td>
                <td className="px-4 py-2.5 text-ink">{row.name}</td>
                <td
                  className={`px-4 py-2.5 text-right font-mono text-[11px] tabular-nums ${
                    value < 0
                      ? "text-danger-ink"
                      : value > 0
                        ? "text-ink"
                        : "text-muted"
                  }`}
                >
                  {formatIdr(value)}
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </ErpFormSectionCard>
  );
}
