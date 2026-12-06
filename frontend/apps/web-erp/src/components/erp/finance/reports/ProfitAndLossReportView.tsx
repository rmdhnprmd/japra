import type { ProfitAndLossReportDto } from "@japra/api-contract";
import { FinancialReportSectionTable } from "@/components/erp/finance/reports/FinancialReportSectionTable";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { formatIdr } from "@/lib/workspace/formatters";

interface ProfitAndLossReportViewProps {
  report: ProfitAndLossReportDto;
}

export function ProfitAndLossReportView({ report }: ProfitAndLossReportViewProps) {
  const { summary, sections } = report;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <ErpStatCard
          label="Revenue"
          value={<p className="font-mono text-base font-bold text-ink">{formatIdr(summary.total_revenue)}</p>}
        />
        <ErpStatCard
          label="COGS"
          value={<p className="font-mono text-base font-bold text-ink">{formatIdr(summary.total_cogs)}</p>}
        />
        <ErpStatCard
          label="Gross Profit"
          value={
            <p
              className={`font-mono text-base font-bold ${
                summary.gross_profit < 0 ? "text-danger-ink" : "text-accent"
              }`}
            >
              {formatIdr(summary.gross_profit)}
            </p>
          }
        />
        <ErpStatCard
          label="Operating Expenses"
          value={<p className="font-mono text-base font-bold text-ink">{formatIdr(summary.total_expenses)}</p>}
        />
        <ErpStatCard
          label="Net Profit"
          value={
            <p
              className={`font-mono text-base font-bold ${
                summary.net_profit < 0 ? "text-danger-ink" : "text-[var(--tint-ink-mint)]"
              }`}
            >
              {formatIdr(summary.net_profit)}
            </p>
          }
        />
      </div>

      <FinancialReportSectionTable
        title="Revenue"
        rows={sections.revenue}
        totalLabel="Total Revenue"
        totalAmount={summary.total_revenue}
        amountKey="amount"
        emptyMessage="No revenue accounts posted in this period."
      />

      <FinancialReportSectionTable
        title="Cost of Goods Sold (COGS)"
        rows={sections.cogs}
        totalLabel="Total COGS"
        totalAmount={summary.total_cogs}
        amountKey="amount"
        emptyMessage="No COGS accounts posted in this period."
      />

      <FinancialReportSectionTable
        title="Operating Expenses"
        rows={sections.expenses}
        totalLabel="Total Operating Expenses"
        totalAmount={summary.total_expenses}
        amountKey="amount"
        emptyMessage="No operating expense accounts posted in this period."
        extraFooterRows={[
          {
            label: "Net Profit / (Loss)",
            amount: summary.net_profit,
            amountClassName:
              summary.net_profit < 0 ? "text-danger-ink" : "text-[var(--tint-ink-mint)]",
          },
        ]}
      />
    </div>
  );
}
