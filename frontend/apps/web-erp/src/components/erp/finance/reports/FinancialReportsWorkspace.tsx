"use client";

import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import { AnalyticDimensionSelectors } from "@/components/erp/finance/shared/AnalyticDimensionSelectors";
import { AccountLedgerReportView } from "@/components/erp/finance/reports/AccountLedgerReportView";
import { AgingReportView } from "@/components/erp/finance/reports/AgingReportView";
import { BalanceSheetReportView } from "@/components/erp/finance/reports/BalanceSheetReportView";
import { CashFlowReportView } from "@/components/erp/finance/reports/CashFlowReportView";
import { FinancialReportPrintModal } from "@/components/erp/finance/reports/FinancialReportPrintModal";
import { FinancialReportSkeleton } from "@/components/erp/finance/reports/FinancialReportSkeleton";
import { FinancialReportToolbar } from "@/components/erp/finance/reports/FinancialReportToolbar";
import { ProfitAndLossReportView } from "@/components/erp/finance/reports/ProfitAndLossReportView";
import {
  formatPeriodLabel,
  isAsOfTab,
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
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { cn } from "@/lib/utils";

const REPORT_TABS = [
  { key: "TB", label: "Trial Balance" },
  { key: "PL", label: "Profit & Loss" },
  { key: "BS", label: "Balance Sheet" },
  { key: "CF", label: "Cash Flow" },
  { key: "GL", label: "Account Ledger" },
  { key: "AR_AGING", label: "AR Aging" },
  { key: "AP_AGING", label: "AP Aging" },
] as const;

const SCOPE_OPTIONS: ReadonlyArray<ErpSegmentedOption<ReportScopeMode>> = [
  { value: "CONTEXT", label: "Branch Scope" },
  { value: "CONSOLIDATED", label: "Consolidated" },
];

const LOADING_MESSAGE = "Generating financial statement...";

function getSearchPlaceholder(tab: ReportTab): string {
  if (tab === "GL") return "Filter journal number or memo...";
  if (tab === "AR_AGING") return "Filter customer or invoice number...";
  if (tab === "AP_AGING") return "Filter supplier or bill number...";
  return "Filter by account code or name...";
}

function FinancialReportsWorkspaceContent() {
  const ws = useFinancialReportsWorkspace();
  const mode = isAsOfTab(ws.reportTab) ? "AS_OF" : "RANGE";
  const periodLabel = formatPeriodLabel(mode, ws.dateFrom, ws.dateTo, ws.asOfDate);
  const hasDateFilter =
    mode === "AS_OF" ? Boolean(ws.asOfDate) : Boolean(ws.dateFrom || ws.dateTo);
  const canExport = !ws.isInitialLoading && !(ws.reportTab === "GL" && !ws.selectedCoaId);

  return (
    <ErpListWorkspaceShell<ReportTab>
      title="Financial Reports"
      description="Trial balance, income statement, balance sheet, cash flow, account ledger detail, and AR/AP aging schedules."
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
        <div className="space-y-3">
          <FinancialReportToolbar
            mode={mode}
            timezone={ws.timezone}
            searchQuery={ws.searchQuery}
            onSearchQueryChange={ws.setSearchQuery}
            searchPlaceholder={getSearchPlaceholder(ws.reportTab)}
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
            canExportCsv={canExport}
            exportingCsv={ws.exportingCsv}
            onExportPdf={ws.openPdfPreview}
            canExportPdf={canExport}
          />
          {ws.reportTab === "PL" || ws.reportTab === "GL" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                Analytic Dimension Filter:
              </span>
              <AnalyticDimensionSelectors
                compact
                value={ws.dimensionFilter}
                onChange={ws.setDimensionFilter}
              />
            </div>
          ) : null}
        </div>
      }
      loading={false}
      loadingMessage={LOADING_MESSAGE}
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
              onSelectAccount={ws.openAccountLedger}
            />
          ) : ws.reportTab === "PL" && ws.pl ? (
            <ProfitAndLossReportView
              report={ws.pl}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
              onSelectAccount={ws.openAccountLedger}
            />
          ) : ws.reportTab === "BS" && ws.bs ? (
            <BalanceSheetReportView
              report={ws.bs}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
              onSelectAccount={ws.openAccountLedger}
            />
          ) : ws.reportTab === "CF" && ws.cf ? (
            <CashFlowReportView
              report={ws.cf}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
            />
          ) : ws.reportTab === "GL" ? (
            <AccountLedgerReportView
              accounts={ws.coaAccounts}
              selectedCoaId={ws.selectedCoaId}
              onSelectCoaId={ws.setSelectedCoaId}
              report={ws.gl}
              periodLabel={periodLabel}
              searchQuery={ws.searchQuery}
            />
          ) : ws.reportTab === "AR_AGING" && ws.arAging ? (
            <AgingReportView
              report={ws.arAging}
              searchQuery={ws.searchQuery}
            />
          ) : ws.reportTab === "AP_AGING" && ws.apAging ? (
            <AgingReportView
              report={ws.apAging}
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

/**
 * Financial Reports workspace orchestrating Trial Balance, Profit & Loss,
 * Balance Sheet, Cash Flow, Account Ledger, AR Aging, and AP Aging views.
 */
export function FinancialReportsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage={LOADING_MESSAGE}>
      <FinancialReportsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
