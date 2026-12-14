"use client";

import { useCallback } from "react";
import type { ReportTab } from "@/components/erp/finance/reports/reportUtils";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import {
  downloadBalanceSheetPdf,
  downloadCashFlowPdf,
  downloadProfitLossPdf,
  downloadTrialBalancePdf,
  fetchBalanceSheetPdfBlob,
  fetchCashFlowPdfBlob,
  fetchProfitLossPdfBlob,
  fetchTrialBalancePdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

export interface FinancialReportPdfPreviewTarget {
  reportTab: ReportTab;
  branchId?: string;
  branchName?: string | null;
  isConsolidated: boolean;
  dateFrom: string;
  dateTo: string;
  asOfDate: string;
  periodLabel: string;
  filename: string;
}

interface FinancialReportPrintModalProps {
  open: boolean;
  target: FinancialReportPdfPreviewTarget | null;
  onClose: () => void;
  onExited?: () => void;
}

const REPORT_LABELS: Record<ReportTab, string> = {
  TB: "Trial Balance",
  PL: "Profit & Loss",
  BS: "Balance Sheet",
  CF: "Cash Flow",
};

/**
 * Reusable A4 PDF preview modal for Trial Balance, Profit & Loss, and Balance Sheet reports.
 */
export function FinancialReportPrintModal({
  open,
  target,
  onClose,
  onExited,
}: FinancialReportPrintModalProps) {
  const reportLabel = target ? REPORT_LABELS[target.reportTab] : "Financial Report";
  const scopeLabel = target
    ? target.isConsolidated
      ? "Consolidated"
      : target.branchName || "Branch Scope"
    : "";

  const documentKey = target
    ? `${target.reportTab}:${target.isConsolidated ? "consolidated" : (target.branchId ?? "branch")}:${target.dateFrom}:${target.dateTo}:${target.asOfDate}`
    : "";

  const fetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!target) {
        return { ok: false, error: "No report selected." };
      }

      if (target.reportTab === "TB") {
        return fetchTrialBalancePdfBlob(
          {
            branch_id: target.branchId,
            date_from: target.dateFrom || undefined,
            date_to: target.dateTo || undefined,
          },
          signal,
        );
      }

      if (target.reportTab === "PL") {
        return fetchProfitLossPdfBlob(
          {
            branch_id: target.branchId,
            date_from: target.dateFrom || undefined,
            date_to: target.dateTo || undefined,
          },
          signal,
        );
      }

      if (target.reportTab === "BS") {
        return fetchBalanceSheetPdfBlob(
          {
            branch_id: target.branchId,
            as_of_date: target.asOfDate || undefined,
          },
          signal,
        );
      }

      return fetchCashFlowPdfBlob(
        {
          branch_id: target.branchId,
          date_from: target.dateFrom || undefined,
          date_to: target.dateTo || undefined,
        },
        signal,
      );
    },
    [target],
  );

  const handleDownloadPdf = useCallback(async () => {
    if (!target) {
      return { ok: false, error: "No report selected." };
    }

    if (target.reportTab === "TB") {
      return downloadTrialBalancePdf(
        {
          branch_id: target.branchId,
          date_from: target.dateFrom || undefined,
          date_to: target.dateTo || undefined,
        },
        target.filename,
      );
    }

    if (target.reportTab === "PL") {
      return downloadProfitLossPdf(
        {
          branch_id: target.branchId,
          date_from: target.dateFrom || undefined,
          date_to: target.dateTo || undefined,
        },
        target.filename,
      );
    }

    if (target.reportTab === "BS") {
      return downloadBalanceSheetPdf(
        {
          branch_id: target.branchId,
          as_of_date: target.asOfDate || undefined,
        },
        target.filename,
      );
    }

    return downloadCashFlowPdf(
      {
        branch_id: target.branchId,
        date_from: target.dateFrom || undefined,
        date_to: target.dateTo || undefined,
      },
      target.filename,
    );
  }, [target]);

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={target !== null}
      documentKey={documentKey}
      filename={target?.filename ?? "financial-report.pdf"}
      ariaLabel={`${reportLabel} A4 PDF print preview`}
      documentNumber={target ? `${scopeLabel} · ${target.periodLabel}` : ""}
      title={`Print ${reportLabel}`}
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      fetchPdfBlob={fetchPdfBlob}
      onDownloadPdf={handleDownloadPdf}
      downloadFallbackError={`Failed to load ${reportLabel} PDF.`}
      onClose={onClose}
      onExited={onExited}
    />
  );
}
