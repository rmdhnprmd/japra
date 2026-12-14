"use client";

import { useCallback, useState } from "react";
import type { FinancialReportPdfPreviewTarget } from "@/components/erp/finance/reports/FinancialReportPrintModal";
import {
  buildFinancialReportCsvFilename,
  buildFinancialReportPdfFilename,
  formatPeriodLabel,
  isValidFilterDate,
  type ReportTab,
} from "@/components/erp/finance/reports/reportUtils";
import {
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

    if (reportTab !== "BS" && validFrom && validTo && validFrom > validTo) {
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
    );
    const periodLabel = formatPeriodLabel(
      reportTab === "BS" ? "AS_OF" : "RANGE",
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
      periodLabel,
      filename,
    });
    setPdfPreviewOpen(true);
  }, [
    asOfDate,
    branchName,
    branchParam,
    dateFrom,
    dateTo,
    isConsolidated,
    reportTab,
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

    if (reportTab !== "BS" && validFrom && validTo && validFrom > validTo) {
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
              : await downloadCashFlowCsv(
                  {
                    branch_id: branchParam,
                    date_from: validFrom || undefined,
                    date_to: validTo || undefined,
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
    dateFrom,
    dateTo,
    exportingCsv,
    isConsolidated,
    reportTab,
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
