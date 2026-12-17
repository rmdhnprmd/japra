import type { BalanceSheetReportDto } from "@japra/api-contract";
import { FinancialReportMetadataBar } from "@/components/erp/finance/reports/FinancialReportMetadataBar";
import { FinancialReportSectionTable } from "@/components/erp/finance/reports/FinancialReportSectionTable";
import {
  filterAccountRows,
  formatSharePercent,
} from "@/components/erp/finance/reports/reportUtils";
import { ErpLegendDot } from "@/components/erp/shared/ui/ErpLegendDot";
import { ErpProgressBar } from "@/components/erp/shared/ui/ErpProgressBar";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { formatIdr } from "@/lib/workspace/formatters";

const LIABILITIES_COLOR = "var(--muted)";
const EQUITY_COLOR = "var(--text)";

interface BalanceSheetReportViewProps {
  report: BalanceSheetReportDto;
  periodLabel: string;
  searchQuery: string;
  onSelectAccount?: (coaId: string) => void;
}

/**
 * Statement-grade Balance Sheet view with Total Assets headline, capital structure
 * bar (Liabilities vs Equity), and Assets / Liabilities / Equity account tables.
 */
export function BalanceSheetReportView({
  report,
  periodLabel,
  searchQuery,
  onSelectAccount,
}: BalanceSheetReportViewProps) {
  const { summary, sections } = report;
  const isSearchActive = searchQuery.trim().length > 0;
  const eliminatedCount = report.eliminated_interbranch_accounts.length;

  const filteredAssets = filterAccountRows(sections.assets, searchQuery);
  const filteredLiabilities = filterAccountRows(sections.liabilities, searchQuery);
  const filteredEquity = filterAccountRows(sections.equity, searchQuery);

  const equityWithCurrentProfit = summary.total_equity + summary.current_period_net_profit;
  const safeLiabilities = Math.max(0, summary.total_liabilities);
  const safeEquity = Math.max(0, equityWithCurrentProfit);
  const capitalTotal = safeLiabilities + safeEquity;

  const figures: ErpSummaryFigure[] = [
    {
      key: "liabilities",
      label: "Total Liabilities",
      value: formatIdr(summary.total_liabilities),
    },
    {
      key: "equity",
      label: "Total Equity",
      value: formatIdr(summary.total_equity),
    },
    {
      key: "current-profit",
      label: "Current Net Profit",
      value: formatIdr(summary.current_period_net_profit),
      tone:
        summary.current_period_net_profit < 0
          ? "danger"
          : summary.current_period_net_profit > 0
            ? "positive"
            : "default",
    },
    {
      key: "liabilities-equity",
      label: "Liabilities & Equity",
      value: formatIdr(summary.total_liabilities_and_equity),
    },
  ];

  return (
    <div className="space-y-8">
      <FinancialReportMetadataBar
        branchName={report.branch_name}
        viewScope={report.view_scope}
        periodLabel={periodLabel}
        eliminationApplied={report.elimination_applied}
        eliminatedAccountCount={eliminatedCount}
        isBalanced={summary.is_balanced}
      />

      <ErpSummaryStrip
        ariaLabel="Balance sheet summary"
        primary={{
          label: "Total Assets",
          value: formatIdr(summary.total_assets),
          hint: summary.is_balanced
            ? "Assets equal Liabilities + Equity"
            : "Balance sheet equation out of balance",
          children:
            capitalTotal > 0 ? (
              <div className="max-w-md space-y-2.5">
                <ErpProgressBar
                  height="xs"
                  trackTone="line"
                  max={capitalTotal}
                  segments={[
                    { value: safeLiabilities, color: LIABILITIES_COLOR },
                    { value: safeEquity, color: EQUITY_COLOR },
                  ]}
                />
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <ErpLegendDot color={LIABILITIES_COLOR} />
                    Liabilities{" "}
                    <span className="tabular-nums text-ink">
                      {formatSharePercent(safeLiabilities, capitalTotal)}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ErpLegendDot color={EQUITY_COLOR} />
                    Equity & Net Profit{" "}
                    <span className="tabular-nums text-ink">
                      {formatSharePercent(safeEquity, capitalTotal)}
                    </span>
                  </span>
                </div>
              </div>
            ) : null,
        }}
        figures={figures}
      />

      <div className="space-y-8">
        <FinancialReportSectionTable
          id="bs-assets-heading"
          title="Assets"
          rows={filteredAssets}
          totalRowCount={sections.assets.length}
          isFiltered={isSearchActive}
          totalLabel="Total Assets"
          totalAmount={summary.total_assets}
          amountKey="balance"
          emptyMessage="No asset accounts posted as of this date."
          onSelectAccount={onSelectAccount}
        />

        <FinancialReportSectionTable
          id="bs-liabilities-heading"
          title="Liabilities"
          rows={filteredLiabilities}
          totalRowCount={sections.liabilities.length}
          isFiltered={isSearchActive}
          totalLabel="Total Liabilities"
          totalAmount={summary.total_liabilities}
          amountKey="balance"
          emptyMessage="No liability accounts posted as of this date."
          onSelectAccount={onSelectAccount}
        />

        <FinancialReportSectionTable
          id="bs-equity-heading"
          title="Equity"
          rows={filteredEquity}
          totalRowCount={sections.equity.length}
          isFiltered={isSearchActive}
          totalLabel="Total Equity"
          totalAmount={summary.total_equity}
          amountKey="balance"
          emptyMessage="No equity accounts posted as of this date."
          onSelectAccount={onSelectAccount}
          extraFooterRows={[
            {
              label: "Current Period Net Profit / (Loss)",
              amount: summary.current_period_net_profit,
              amountClassName:
                summary.current_period_net_profit < 0
                  ? "text-danger-ink"
                  : summary.current_period_net_profit > 0
                    ? "text-positive"
                    : "text-ink",
            },
            {
              label: "Total Liabilities & Equity",
              amount: summary.total_liabilities_and_equity,
              isGrandTotal: true,
            },
          ]}
        />
      </div>
    </div>
  );
}
