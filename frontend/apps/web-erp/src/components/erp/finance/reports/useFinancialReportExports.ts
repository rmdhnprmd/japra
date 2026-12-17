"use client";

import { useCallback, useState } from "react";
import type { FinancialReportPdfPreviewTarget } from "@/components/erp/finance/reports/FinancialReportPrintModal";
import {
  buildFinancialReportCsvFilename,
  buildFinancialReportPdfFilename,
  formatPeriodLabel,
  isAsOfTab,
  isValidFilterDate,
  type ReportTab,
} from "@/components/erp/finance/reports/reportUtils";
import {
  downloadAccountLedgerCsv,
  downloadApAgingCsv,
  downloadArAgingCsv,
  downloadBalanceSheetCsv,
  downloadCashFlowCsv,
  downloadProfitLossCsv,
  downloadTrialBalanceCsv,
} from "@/lib/workspace/workspaceClient";

interface UseFinancialReportExportsParams {
  reportTab: ReportTab;
  branchParam?: string;
  branchName?: string | null;
  isConsolidated: boolean;
  dateFrom: string;
  dateTo: string;
  asOfDate: string;
  selectedCoaId?: string;
  selectedCoaCode?: string;
  costCenterId?: string;
  departmentId?: string;
  projectId?: string;
  setErrorMessage: (msg: string) => void;
}

/**
 * Coordinates PDF print-preview modal state and CSV downloads for financial statements.
 */
export function useFinancialReportExports({
  reportTab,
  branchParam,
  branchName,
  isConsolidated,
  dateFrom,
  dateTo,
  asOfDate,
  selectedCoaId,
  selectedCoaCode,
  costCenterId,
  departmentId,
  projectId,
  setErrorMessage,
}: UseFinancialReportExportsParams) {
  const [exportingCsv, setExportingCsv] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewTarget, setPdfPreviewTarget] =
    useState<FinancialReportPdfPreviewTarget | null>(null);

  const openPdfPreview = useCallback(() => {
    const validFrom = isValidFilterDate(dateFrom) ? dateFrom : "";
    const validTo = isValidFilterDate(dateTo) ? dateTo : "";
    const validAsOf = isValidFilterDate(asOfDate) ? asOfDate : "";
    const asOfMode = isAsOfTab(reportTab);

    if (reportTab === "GL" && !selectedCoaId) {
      setErrorMessage("Select an account first to export Account Ledger PDF.");
      return;
    }

    if (!asOfMode && validFrom && validTo && validFrom > validTo) {
      setErrorMessage("Start date must be on or before end date.");
      return;
    }

    const filename = buildFinancialReportPdfFilename(
      reportTab,
      isConsolidated,
      branchName ?? undefined,
      validFrom,
      validTo,
      validAsOf,
      selectedCoaCode,
    );
    const periodLabel = formatPeriodLabel(
      asOfMode ? "AS_OF" : "RANGE",
      validFrom,
      validTo,
      validAsOf,
    );

    setPdfPreviewTarget({
      reportTab,
      branchId: branchParam,
      branchName,
      isConsolidated,
      dateFrom: validFrom,
      dateTo: validTo,
      asOfDate: validAsOf,
      coaId: selectedCoaId,
      costCenterId: costCenterId || undefined,
      departmentId: departmentId || undefined,
      projectId: projectId || undefined,
      periodLabel,
      filename,
    });
    setPdfPreviewOpen(true);
  }, [
    asOfDate,
    branchName,
    branchParam,
    costCenterId,
    dateFrom,
    dateTo,
    departmentId,
    isConsolidated,
    projectId,
    reportTab,
    selectedCoaCode,
    selectedCoaId,
    setErrorMessage,
  ]);

  const closePdfPreview = useCallback(() => {
    setPdfPreviewOpen(false);
  }, []);

  const clearPdfPreviewTarget = useCallback(() => {
    setPdfPreviewTarget(null);
  }, []);

  const handleExportCsv = useCallback(async () => {
    if (exportingCsv) return;
    const validFrom = isValidFilterDate(dateFrom) ? dateFrom : "";
    const validTo = isValidFilterDate(dateTo) ? dateTo : "";
    const validAsOf = isValidFilterDate(asOfDate) ? asOfDate : "";
    const asOfMode = isAsOfTab(reportTab);

    if (reportTab === "GL" && !selectedCoaId) {
      setErrorMessage("Select an account first to export Account Ledger CSV.");
      return;
    }

    if (!asOfMode && validFrom && validTo && validFrom > validTo) {
      setErrorMessage("Start date must be on or before end date.");
      return;
    }

    const filename = buildFinancialReportCsvFilename(
      reportTab,
      isConsolidated,
      branchName ?? undefined,
      validFrom,
      validTo,
      validAsOf,
      selectedCoaCode,
    );

    setExportingCsv(true);
    try {
      const res =
        reportTab === "TB"
          ? await downloadTrialBalanceCsv(
              {
                branch_id: branchParam,
                date_from: validFrom || undefined,
                date_to: validTo || undefined,
              },
              filename,
            )
          : reportTab === "PL"
            ? await downloadProfitLossCsv(
                {
                  branch_id: branchParam,
                  date_from: validFrom || undefined,
                  date_to: validTo || undefined,
                  cost_center_id: costCenterId || undefined,
                  department_id: departmentId || undefined,
                  project_id: projectId || undefined,
                },
                filename,
              )
            : reportTab === "BS"
              ? await downloadBalanceSheetCsv(
                  {
                    branch_id: branchParam,
                    as_of_date: validAsOf || undefined,
                  },
                  filename,
                )
              : reportTab === "CF"
                ? await downloadCashFlowCsv(
                    {
                      branch_id: branchParam,
                      date_from: validFrom || undefined,
                      date_to: validTo || undefined,
                    },
                    filename,
                  )
                : reportTab === "GL"
                  ? await downloadAccountLedgerCsv(
                      {
                        coa_id: selectedCoaId ?? "",
                        branch_id: branchParam,
                        date_from: validFrom || undefined,
                        date_to: validTo || undefined,
                        cost_center_id: costCenterId || undefined,
                        department_id: departmentId || undefined,
                        project_id: projectId || undefined,
                      },
                      filename,
                    )
                  : reportTab === "AR_AGING"
                    ? await downloadArAgingCsv(
                        {
                          branch_id: branchParam,
                          as_of_date: validAsOf || undefined,
                        },
                        filename,
                      )
                    : await downloadApAgingCsv(
                        {
                          branch_id: branchParam,
                          as_of_date: validAsOf || undefined,
                        },
                        filename,
                      );

      if (!res.ok) {
        setErrorMessage(res.error ?? "Failed to export CSV.");
      }
    } finally {
      setExportingCsv(false);
    }
  }, [
    asOfDate,
    branchName,
    branchParam,
    costCenterId,
    dateFrom,
    dateTo,
    departmentId,
    exportingCsv,
    isConsolidated,
    projectId,
    reportTab,
    selectedCoaCode,
    selectedCoaId,
    setErrorMessage,
  ]);

  return {
    exportingCsv,
    pdfPreviewOpen,
    pdfPreviewTarget,
    openPdfPreview,
    closePdfPreview,
    clearPdfPreviewTarget,
    handleExportCsv,
  };
}
