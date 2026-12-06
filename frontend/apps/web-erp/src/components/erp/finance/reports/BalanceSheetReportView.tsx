import type { BalanceSheetReportDto } from "@japra/api-contract";
import { FinancialReportSectionTable } from "@/components/erp/finance/reports/FinancialReportSectionTable";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";

interface BalanceSheetReportViewProps {
  report: BalanceSheetReportDto;
}

export function BalanceSheetReportView({ report }: BalanceSheetReportViewProps) {
  const { summary, sections } = report;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ErpStatCard
          label="Total Assets"
          value={<p className="font-mono text-base font-bold text-ink">{formatIdr(summary.total_assets)}</p>}
        />
        <ErpStatCard
          label="Total Liabilities"
          value={
            <p className="font-mono text-base font-bold text-ink">{formatIdr(summary.total_liabilities)}</p>
          }
        />
        <ErpStatCard
          label="Equity + Current Net Profit"
          value={
            <p className="font-mono text-base font-bold text-ink">
              {formatIdr(summary.total_equity + summary.current_period_net_profit)}
            </p>
          }
        />
        <ErpStatCard
          label="Balance Sheet Equation"
          value={
            <ErpStatusBadge tone={summary.is_balanced ? "mint" : "danger"} mono={false} className="mt-1">
              {summary.is_balanced ? "Balanced" : "Unbalanced"}
            </ErpStatusBadge>
          }
        />
      </div>

      <FinancialReportSectionTable
        title="Assets"
        rows={sections.assets}
        totalLabel="Total Assets"
        totalAmount={summary.total_assets}
        amountKey="balance"
        emptyMessage="No asset accounts posted as of this date."
      />

      <FinancialReportSectionTable
        title="Liabilities"
        rows={sections.liabilities}
        totalLabel="Total Liabilities"
        totalAmount={summary.total_liabilities}
        amountKey="balance"
        emptyMessage="No liability accounts posted as of this date."
      />

      <FinancialReportSectionTable
        title="Equity"
        rows={sections.equity}
        totalLabel="Total Equity"
        totalAmount={summary.total_equity}
        amountKey="balance"
        emptyMessage="No equity accounts posted as of this date."
        extraFooterRows={[
          {
            label: "Current Period Net Profit / (Loss)",
            amount: summary.current_period_net_profit,
            amountClassName:
              summary.current_period_net_profit < 0
                ? "text-danger-ink"
                : "text-[var(--tint-ink-mint)]",
          },
          {
            label: "Total Liabilities & Equity",
            amount: summary.total_liabilities_and_equity,
          },
        ]}
      />
    </div>
  );
}
