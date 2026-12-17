import type { FinancialReportAccountRow } from "@japra/api-contract";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

export interface FinancialReportFooterRow {
  label: string;
  amount: number;
  amountClassName?: string;
  isGrandTotal?: boolean;
}

interface FinancialReportSectionTableProps {
  id: string;
  title: string;
  description?: string;
  rows: readonly FinancialReportAccountRow[];
  totalRowCount?: number;
  isFiltered?: boolean;
  totalLabel: string;
  totalAmount: number;
  amountKey: "amount" | "balance";
  emptyMessage?: string;
  filteredEmptyMessage?: string;
  extraFooterRows?: readonly FinancialReportFooterRow[];
  onSelectAccount?: (coaId: string) => void;
}

function accountCountLabel(visibleCount: number, totalCount: number, isFiltered: boolean): string {
  const unit = totalCount === 1 ? "account" : "accounts";
  if (isFiltered && visibleCount !== totalCount) {
    return `${visibleCount} of ${totalCount} ${unit}`;
  }
  return `${totalCount} ${unit}`;
}

/**
 * Reusable statement-grade section table (Revenue, COGS, Expenses, Assets, Liabilities, Equity)
 * with flat section header, hairline-divided rows, and subtotal/grand-total footer rules.
 */
export function FinancialReportSectionTable({
  id,
  title,
  description,
  rows,
  totalRowCount,
  isFiltered = false,
  totalLabel,
  totalAmount,
  amountKey,
  emptyMessage = "No posted account balances in this section.",
  filteredEmptyMessage = "No matching accounts in this section.",
  extraFooterRows,
  onSelectAccount,
}: FinancialReportSectionTableProps) {
  const totalCount = totalRowCount ?? rows.length;
  const resolvedEmptyMessage = isFiltered && totalCount > 0 ? filteredEmptyMessage : emptyMessage;

  return (
    <section className="space-y-3" aria-labelledby={id}>
      <ErpSectionHeader
        id={id}
        title={title}
        description={description}
        meta={
          <span className="inline-flex items-center gap-2">
            <span>{accountCountLabel(rows.length, totalCount, isFiltered)}</span>
            <span aria-hidden className="text-line-strong">
              ·
            </span>
            <span className="font-mono font-medium text-ink">{formatIdr(totalAmount)}</span>
          </span>
        }
      />

      <ErpTableShell
        scrollable={false}
        head={
          <tr>
            <th scope="col" className="w-28 px-4 py-3">
              Code
            </th>
            <th scope="col" className="px-4 py-3">
              Account
            </th>
            <th scope="col" className="px-4 py-3 text-right">
              Amount
            </th>
          </tr>
        }
        footClassName="bg-surface-2/40 font-semibold text-ink"
        foot={
          <>
            <tr className="border-t border-line">
              <td colSpan={2} className="px-4 py-2.5 text-xs font-medium text-ink">
                {totalLabel}
              </td>
              <td
                className={cn(
                  "px-4 py-2.5 text-right font-mono text-xs tabular-nums",
                  totalAmount < 0 ? "text-danger-ink" : "text-ink",
                )}
              >
                {formatIdr(totalAmount)}
              </td>
            </tr>
            {extraFooterRows?.map((extra) => (
              <tr
                key={extra.label}
                className={cn(
                  extra.isGrandTotal
                    ? "border-t-2 border-line-strong bg-surface-2/70 text-[13px]"
                    : "border-t border-line text-xs",
                )}
              >
                <td colSpan={2} className="px-4 py-3 font-semibold text-ink">
                  {extra.label}
                </td>
                <td
                  className={cn(
                    "px-4 py-3 text-right font-mono tabular-nums font-semibold",
                    extra.isGrandTotal ? "text-[13px]" : "text-xs",
                    extra.amountClassName ?? (extra.amount < 0 ? "text-danger-ink" : "text-ink"),
                  )}
                >
                  {formatIdr(extra.amount)}
                </td>
              </tr>
            ))}
          </>
        }
      >
        {rows.length === 0 ? (
          <ErpTableEmptyRow colSpan={3} message={resolvedEmptyMessage} />
        ) : (
          rows.map((row) => {
            const value = row[amountKey] ?? row.net_balance;
            return (
              <tr key={row.coa_id} className="transition-colors hover:bg-surface-2/40">
                <td className="px-4 py-3 font-mono text-xs font-semibold text-accent">
                  {onSelectAccount && row.coa_id !== "interbranch-in-transit" ? (
                    <button
                      type="button"
                      onClick={() => onSelectAccount(row.coa_id)}
                      className="cursor-pointer font-mono text-xs font-semibold text-accent underline-offset-4 hover:underline"
                      title={`View Account Ledger for ${row.code}`}
                    >
                      {row.code}
                    </button>
                  ) : (
                    row.code
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-ink">{row.name}</td>
                <td
                  className={cn(
                    "px-4 py-3 text-right font-mono text-xs tabular-nums",
                    value < 0
                      ? "text-danger-ink"
                      : value > 0
                        ? "text-ink"
                        : "text-muted",
                  )}
                >
                  {formatIdr(value)}
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </section>
  );
}
