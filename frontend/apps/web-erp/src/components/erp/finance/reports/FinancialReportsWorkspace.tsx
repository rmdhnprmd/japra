"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { BalanceSheetReportView } from "@/components/erp/finance/reports/BalanceSheetReportView";
import { CashFlowReportView } from "@/components/erp/finance/reports/CashFlowReportView";
import { FinancialReportPrintModal } from "@/components/erp/finance/reports/FinancialReportPrintModal";
import { FinancialReportSkeleton } from "@/components/erp/finance/reports/FinancialReportSkeleton";
import { FinancialReportToolbar } from "@/components/erp/finance/reports/FinancialReportToolbar";
import { ProfitAndLossReportView } from "@/components/erp/finance/reports/ProfitAndLossReportView";
import {
  formatPeriodLabel,
  type ReportScopeMode,
  type ReportTab,
} from "@/components/erp/finance/reports/reportUtils";
import { TrialBalanceReportView } from "@/components/erp/finance/reports/TrialBalanceReportView";
import { useFinancialReportsWorkspace } from "@/components/erp/finance/reports/useFinancialReportsWorkspace";
import {
  ErpSegmentedControl,
  type ErpSegmentedOption,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { cn } from "@/lib/utils";

const REPORT_TABS = [
  { key: "TB", label: "Trial Balance" },
  { key: "PL", label: "Profit & Loss" },
  { key: "BS", label: "Balance Sheet" },
  { key: "CF", label: "Cash Flow" },
] as const;

const SCOPE_OPTIONS: ReadonlyArray<ErpSegmentedOption<ReportScopeMode>> = [
  { value: "CONTEXT", label: "Branch Scope" },
  { value: "CONSOLIDATED", label: "Consolidated" },
];

/**
 * Financial Reports workspace orchestrating Trial Balance, Profit & Loss,
 * and Balance Sheet statements across branch or consolidated scopes.
 */
export function FinancialReportsWorkspace() {
  const ws = useFinancialReportsWorkspace();
  const mode = ws.reportTab === "BS" ? "AS_OF" : "RANGE";
  const periodLabel = formatPeriodLabel(mode, ws.dateFrom, ws.dateTo, ws.asOfDate);
  const hasDateFilter =
    mode === "AS_OF" ? Boolean(ws.asOfDate) : Boolean(ws.dateFrom || ws.dateTo);

  return (
    <ErpListWorkspaceShell<ReportTab>
      title="Financial Reports"
      description="Trial balance, income statement, balance sheet, and cash flow with automatic inter-branch elimination in consolidated view."
      headerActions={
        ws.isTenantAdmin ? (
          <ErpSegmentedControl<ReportScopeMode>
            id="report-scope"
            ariaLabel="Report scope"
            size="sm"
            className="w-auto"
            options={SCOPE_OPTIONS}
            value={ws.scopeOverride}
            onChange={ws.setScopeOverride}
          />
        ) : null
      }
      subNav={<FinanceSubNav />}
      tabs={{
        ariaLabel: "Financial statement views",
        activeKey: ws.reportTab,
        onChange: ws.setReportTab,
        items: REPORT_TABS,
      }}
      feedback={ws.feedback}
      beforeContent={
        <FinancialReportToolbar
          mode={mode}
          timezone={ws.timezone}
          searchQuery={ws.searchQuery}
          onSearchQueryChange={ws.setSearchQuery}
          dateFrom={ws.dateFrom}
          dateTo={ws.dateTo}
          asOfDate={ws.asOfDate}
          onDateFromChange={ws.setDateFrom}
          onDateToChange={ws.setDateTo}
          onAsOfDateChange={ws.setAsOfDate}
          onSelectRangePreset={ws.applyRangePreset}
          onSelectAsOfPreset={ws.applyAsOfPreset}
          onResetDates={ws.resetDates}
          onRefresh={() => void ws.reload()}
          isRefreshing={ws.isRefreshing}
          onExportCsv={() => void ws.handleExportCsv()}
          canExportCsv={!ws.isInitialLoading}
          exportingCsv={ws.exportingCsv}
          onExportPdf={ws.openPdfPreview}
          canExportPdf={!ws.isInitialLoading}
        />
      }
      loading={false}
      loadingMessage="Generating financial statement..."
      className="space-y-6"
    >
      {ws.isInitialLoading ? (
        <FinancialReportSkeleton />
      ) : (
        <div
          className={cn(
            "transition-opacity duration-150",
            ws.isRefreshing && "opacity-60",
          )}
        >
          {ws.reportTab === "TB" && ws.tb ? (
            <TrialBalanceReportView
              report={ws.tb}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
              hasDateFilter={hasDateFilter}
              onClearSearch={() => ws.setSearchQuery("")}
              onResetDates={ws.resetDates}
            />
          ) : ws.reportTab === "PL" && ws.pl ? (
            <ProfitAndLossReportView
              report={ws.pl}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
            />
          ) : ws.reportTab === "BS" && ws.bs ? (
            <BalanceSheetReportView
              report={ws.bs}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
            />
          ) : ws.reportTab === "CF" && ws.cf ? (
            <CashFlowReportView
              report={ws.cf}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
            />
          ) : null}
        </div>
      )}
      <FinancialReportPrintModal
        open={ws.pdfPreviewOpen}
        target={ws.pdfPreviewTarget}
        onClose={ws.closePdfPreview}
        onExited={ws.clearPdfPreviewTarget}
      />
    </ErpListWorkspaceShell>
  );
}
