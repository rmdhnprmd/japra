import type { TrialBalanceReportDto } from "@japra/api-contract";
import { Scale } from "lucide-react";
import { FinancialReportMetadataBar } from "@/components/erp/finance/reports/FinancialReportMetadataBar";
import { filterAccountRows } from "@/components/erp/finance/reports/reportUtils";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpEmptyState } from "@/components/erp/shared/ui/ErpEmptyState";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface TrialBalanceReportViewProps {
  report: TrialBalanceReportDto;
  periodLabel: string;
  searchQuery: string;
  hasDateFilter: boolean;
  onClearSearch: () => void;
  onResetDates: () => void;
  onSelectAccount?: (coaId: string) => void;
}

/**
 * Quiet-luxury Trial Balance statement with hairline-divided summary strip,
 * balanced status verification, and clean debit/credit ledger table.
 */
export function TrialBalanceReportView({
  report,
  periodLabel,
  searchQuery,
  hasDateFilter,
  onClearSearch,
  onResetDates,
  onSelectAccount,
}: TrialBalanceReportViewProps) {
  const filteredRows = filterAccountRows(report.rows, searchQuery);
  const isSearchActive = searchQuery.trim().length > 0;
  const variance = report.totals.debit - report.totals.credit;
  const eliminatedCount = report.eliminated_interbranch_accounts.length;

  const figures: ErpSummaryFigure[] = [
    {
      key: "total-credits",
      label: "Total Credits",
      value: formatIdr(report.totals.credit),
    },
    {
      key: "net-variance",
      label: "Net Variance",
      value: formatIdr(variance),
      tone: report.totals.is_balanced ? "positive" : "danger",
      hint: report.totals.is_balanced ? "Zero variance" : "Requires reconciliation",
    },
    {
      key: "posted-accounts",
      label: "Posted Accounts",
      value: report.rows.length,
      hint: report.elimination_applied
        ? `${eliminatedCount} inter-branch ${eliminatedCount === 1 ? "account" : "accounts"} eliminated`
        : "Branch ledger scope",
    },
  ];

  const accountMeta = isSearchActive
    ? `${filteredRows.length} of ${report.rows.length} accounts`
    : `${report.rows.length} ${report.rows.length === 1 ? "account" : "accounts"}`;

  return (
    <div className="space-y-8">
      <FinancialReportMetadataBar
        branchName={report.branch_name}
        viewScope={report.view_scope}
        periodLabel={periodLabel}
        eliminationApplied={report.elimination_applied}
        eliminatedAccountCount={eliminatedCount}
        isBalanced={report.totals.is_balanced}
      />

      <ErpSummaryStrip
        ariaLabel="Trial balance summary"
        primary={{
          label: "Total Debits",
          value: formatIdr(report.totals.debit),
          hint: report.totals.is_balanced
            ? "Debits equal credits across posted accounts"
            : "Out of balance — review unposted or mismatched entries",
        }}
        figures={figures}
      />

      <section className="space-y-3" aria-labelledby="tb-accounts-heading">
        <ErpSectionHeader
          id="tb-accounts-heading"
          title="Account Balances"
          meta={accountMeta}
        />

        {filteredRows.length === 0 ? (
          <ErpEmptyState
            icon={Scale}
            title={
              isSearchActive
                ? "No matching accounts in Trial Balance"
                : "No posted trial balance entries"
            }
            description={
              isSearchActive
                ? `No posted accounts match "${searchQuery.trim()}".`
                : "Adjust the date range or post journal entries to inspect account debit and credit totals."
            }
            actions={
              isSearchActive || hasDateFilter ? (
                <>
                  {isSearchActive ? (
                    <ErpButton type="button" variant="secondary" size="sm" onClick={onClearSearch}>
                      Clear search
                    </ErpButton>
                  ) : null}
                  {hasDateFilter ? (
                    <ErpButton type="button" variant="ghost" size="sm" onClick={onResetDates}>
                      Reset dates
                    </ErpButton>
                  ) : null}
                </>
              ) : undefined
            }
          />
        ) : (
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
                  Debit
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Credit
                </th>
              </tr>
            }
            footClassName="border-t-2 border-line-strong bg-surface-2/70 font-semibold text-ink"
            foot={
              <tr>
                <td colSpan={2} className="px-4 py-3 text-[13px] font-semibold text-ink">
                  Totals
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-ink">
                  {formatIdr(report.totals.debit)}
                </td>
                <td className="px-4 py-3 text-right font-mono text-[13px] tabular-nums text-ink">
                  {formatIdr(report.totals.credit)}
                </td>
              </tr>
            }
          >
            {filteredRows.map((row) => (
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
                    row.debit > 0 ? "text-ink" : "text-muted",
                  )}
                >
                  {formatIdr(row.debit)}
                </td>
                <td
                  className={cn(
                    "px-4 py-3 text-right font-mono text-xs tabular-nums",
                    row.credit > 0 ? "text-ink" : "text-muted",
                  )}
                >
                  {formatIdr(row.credit)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        )}
      </section>
    </div>
  );
}
