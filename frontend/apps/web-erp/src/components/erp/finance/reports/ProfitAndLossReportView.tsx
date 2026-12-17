import type { ProfitAndLossReportDto } from "@japra/api-contract";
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
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

const COGS_COLOR = "var(--muted)";
const EXPENSE_COLOR = "var(--warning)";
const NET_PROFIT_COLOR = "var(--positive)";

interface ProfitAndLossReportViewProps {
  report: ProfitAndLossReportDto;
  periodLabel: string;
  searchQuery: string;
  onSelectAccount?: (coaId: string) => void;
}

/**
 * Statement-grade Profit & Loss view with net profit summary strip, revenue
 * composition bar, and Revenue / COGS / Operating Expenses account tables.
 */
export function ProfitAndLossReportView({
  report,
  periodLabel,
  searchQuery,
  onSelectAccount,
}: ProfitAndLossReportViewProps) {
  const { summary, sections } = report;
  const isSearchActive = searchQuery.trim().length > 0;

  const filteredRevenue = filterAccountRows(sections.revenue, searchQuery);
  const filteredCogs = filterAccountRows(sections.cogs, searchQuery);
  const filteredExpenses = filterAccountRows(sections.expenses, searchQuery);

  const canRenderMix =
    summary.total_revenue > 0 &&
    (summary.total_cogs > 0 || summary.total_expenses > 0 || summary.net_profit > 0);
  const safeCogs = Math.max(0, summary.total_cogs);
  const safeExpenses = Math.max(0, summary.total_expenses);
  const safeNetProfit = Math.max(0, summary.net_profit);

  const figures: ErpSummaryFigure[] = [
    {
      key: "revenue",
      label: "Revenue",
      value: formatIdr(summary.total_revenue),
    },
    {
      key: "cogs",
      label: "Cost of Goods Sold",
      value: formatIdr(summary.total_cogs),
    },
    {
      key: "gross-profit",
      label: "Gross Profit",
      value: formatIdr(summary.gross_profit),
      tone: summary.gross_profit < 0 ? "danger" : "default",
      hint:
        summary.total_revenue > 0
          ? `Gross margin ${formatSharePercent(summary.gross_profit, summary.total_revenue)}`
          : undefined,
    },
    {
      key: "expenses",
      label: "Operating Expenses",
      value: formatIdr(summary.total_expenses),
    },
  ];

  return (
    <div className="space-y-8">
      <FinancialReportMetadataBar
        branchName={report.branch_name}
        viewScope={report.view_scope}
        periodLabel={periodLabel}
        eliminationApplied={report.elimination_applied}
      />

      <ErpSummaryStrip
        ariaLabel="Profit and loss summary"
        primary={{
          label: summary.net_profit < 0 ? "Net Loss" : "Net Profit",
          value: (
            <span
              className={cn(
                summary.net_profit < 0
                  ? "text-danger"
                  : summary.net_profit > 0
                    ? "text-positive"
                    : "text-ink",
              )}
            >
              {formatIdr(summary.net_profit)}
            </span>
          ),
          hint:
            summary.total_revenue > 0
              ? `Net margin ${formatSharePercent(summary.net_profit, summary.total_revenue)}`
              : "No revenue posted in selected period",
          children: canRenderMix ? (
            <div className="max-w-md space-y-2.5">
              <ErpProgressBar
                height="xs"
                trackTone="line"
                max={summary.total_revenue}
                segments={[
                  { value: safeCogs, color: COGS_COLOR },
                  { value: safeExpenses, color: EXPENSE_COLOR },
                  { value: safeNetProfit, color: NET_PROFIT_COLOR },
                ]}
              />
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11.5px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <ErpLegendDot color={COGS_COLOR} />
                  COGS{" "}
                  <span className="tabular-nums text-ink">
                    {formatSharePercent(safeCogs, summary.total_revenue)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ErpLegendDot color={EXPENSE_COLOR} />
                  OpEx{" "}
                  <span className="tabular-nums text-ink">
                    {formatSharePercent(safeExpenses, summary.total_revenue)}
                  </span>
                </span>
                {summary.net_profit > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <ErpLegendDot color={NET_PROFIT_COLOR} />
                    Net Margin{" "}
                    <span className="tabular-nums text-ink">
                      {formatSharePercent(safeNetProfit, summary.total_revenue)}
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          ) : null,
        }}
        figures={figures}
      />

      <div className="space-y-8">
        <FinancialReportSectionTable
          id="pl-revenue-heading"
          title="Revenue"
          rows={filteredRevenue}
          totalRowCount={sections.revenue.length}
          isFiltered={isSearchActive}
          totalLabel="Total Revenue"
          totalAmount={summary.total_revenue}
          amountKey="amount"
          emptyMessage="No revenue accounts posted in this period."
          onSelectAccount={onSelectAccount}
        />

        <FinancialReportSectionTable
          id="pl-cogs-heading"
          title="Cost of Goods Sold"
          rows={filteredCogs}
          totalRowCount={sections.cogs.length}
          isFiltered={isSearchActive}
          totalLabel="Total COGS"
          totalAmount={summary.total_cogs}
          amountKey="amount"
          emptyMessage="No COGS accounts posted in this period."
          onSelectAccount={onSelectAccount}
        />

        <FinancialReportSectionTable
          id="pl-expenses-heading"
          title="Operating Expenses"
          rows={filteredExpenses}
          totalRowCount={sections.expenses.length}
          isFiltered={isSearchActive}
          totalLabel="Total Operating Expenses"
          totalAmount={summary.total_expenses}
          amountKey="amount"
          emptyMessage="No operating expense accounts posted in this period."
          onSelectAccount={onSelectAccount}
          extraFooterRows={[
            {
              label: "Net Profit / (Loss)",
              amount: summary.net_profit,
              isGrandTotal: true,
              amountClassName:
                summary.net_profit < 0
                  ? "text-danger-ink"
                  : summary.net_profit > 0
                    ? "text-positive"
                    : "text-ink",
            },
          ]}
        />
      </div>
    </div>
  );
}
