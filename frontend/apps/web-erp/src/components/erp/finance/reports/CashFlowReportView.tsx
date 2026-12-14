import type { CashFlowReportDto } from "@japra/api-contract";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { FinancialReportMetadataBar } from "@/components/erp/finance/reports/FinancialReportMetadataBar";
import { FinancialReportSectionTable } from "@/components/erp/finance/reports/FinancialReportSectionTable";
import { filterAccountRows } from "@/components/erp/finance/reports/reportUtils";
import {
  ErpSummaryStrip,
  type ErpSummaryFigure,
} from "@/components/erp/shared/ui/ErpSummaryStrip";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";

interface CashFlowReportViewProps {
  report: CashFlowReportDto;
  periodLabel: string;
  searchQuery: string;
}

/**
 * Direct Cash Flow Statement view showing Operating, Investing, and Financing
 * cash activities alongside opening-to-closing cash reconciliation.
 */
export function CashFlowReportView({
  report,
  periodLabel,
  searchQuery,
}: CashFlowReportViewProps) {
  const { summary, sections } = report;
  const isSearchActive = searchQuery.trim().length > 0;

  const filteredOperating = filterAccountRows(sections.operating, searchQuery);
  const filteredInvesting = filterAccountRows(sections.investing, searchQuery);
  const filteredFinancing = filterAccountRows(sections.financing, searchQuery);

  const figures: ErpSummaryFigure[] = [
    {
      key: "opening-cash",
      label: "Opening Cash",
      value: formatIdr(summary.opening_cash),
    },
    {
      key: "operating-net",
      label: "Operating",
      value: formatIdr(summary.operating_net),
      tone: summary.operating_net < 0 ? "danger" : "default",
    },
    {
      key: "investing-net",
      label: "Investing",
      value: formatIdr(summary.investing_net),
      tone: summary.investing_net < 0 ? "danger" : "default",
    },
    {
      key: "financing-net",
      label: "Financing",
      value: formatIdr(summary.financing_net),
      tone: summary.financing_net < 0 ? "danger" : "default",
    },
    {
      key: "net-change",
      label: "Net Change",
      value: formatIdr(summary.net_cash_change),
      tone: summary.net_cash_change < 0 ? "danger" : "positive",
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
        ariaLabel="Cash flow summary"
        primary={{
          label: "Closing Cash",
          value: (
            <span
              className={cn(
                summary.closing_cash < 0
                  ? "text-danger"
                  : summary.closing_cash > 0
                    ? "text-positive"
                    : "text-ink",
              )}
            >
              {formatIdr(summary.closing_cash)}
            </span>
          ),
          hint: `${report.cash_accounts.length} cash & equivalent ${report.cash_accounts.length === 1 ? "account" : "accounts"}`,
        }}
        figures={figures}
      />

      <FinancialReportSectionTable
        id="cf-operating"
        title="Operating Activities"
        description="Cash receipts and disbursements from core revenue, COGS, working capital, and operating expenses."
        rows={filteredOperating}
        totalRowCount={sections.operating.length}
        isFiltered={isSearchActive}
        totalLabel="Net Cash from Operating Activities"
        totalAmount={summary.operating_net}
        amountKey="amount"
        emptyMessage="No operating cash movements recorded in this period."
      />

      <FinancialReportSectionTable
        id="cf-investing"
        title="Investing Activities"
        description="Fixed asset acquisitions, disposals, and long-term capital expenditures."
        rows={filteredInvesting}
        totalRowCount={sections.investing.length}
        isFiltered={isSearchActive}
        totalLabel="Net Cash from Investing Activities"
        totalAmount={summary.investing_net}
        amountKey="amount"
        emptyMessage="No investing cash movements recorded in this period."
      />

      <FinancialReportSectionTable
        id="cf-financing"
        title="Financing Activities"
        description="Paid-in capital, equity movements, and long-term financing obligations."
        rows={filteredFinancing}
        totalRowCount={sections.financing.length}
        isFiltered={isSearchActive}
        totalLabel="Net Cash from Financing Activities"
        totalAmount={summary.financing_net}
        amountKey="amount"
        emptyMessage="No financing cash movements recorded in this period."
        extraFooterRows={[
          {
            label: "Net Increase / (Decrease) in Cash",
            amount: summary.net_cash_change,
            amountClassName:
              summary.net_cash_change < 0 ? "text-danger-ink" : "text-positive-ink",
          },
          {
            label: "Closing Cash & Equivalents",
            amount: summary.closing_cash,
            isGrandTotal: true,
          },
        ]}
      />

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs",
          summary.is_reconciled
            ? "border-positive/25 bg-positive-tint/40 text-positive-ink"
            : "border-danger/30 bg-danger-tint/40 text-danger-ink",
        )}
      >
        <div className="flex items-center gap-2 font-medium">
          {summary.is_reconciled ? (
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
          )}
          <span>
            {summary.is_reconciled
              ? "Cash Flow reconciles to General Ledger Cash & Bank closing balances."
              : "Cash Flow closing total differs from Ledger Cash & Bank closing balance."}
          </span>
        </div>
        <span className="font-mono tabular-nums">
          Ledger Closing: {formatIdr(summary.ledger_closing_cash)}
        </span>
      </div>
    </div>
  );
}
