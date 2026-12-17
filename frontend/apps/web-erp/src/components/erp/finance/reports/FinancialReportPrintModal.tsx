"use client";

import { useCallback } from "react";
import type { ReportTab } from "@/components/erp/finance/reports/reportUtils";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import {
  downloadAccountLedgerPdf,
  downloadApAgingPdf,
  downloadArAgingPdf,
  downloadBalanceSheetPdf,
  downloadCashFlowPdf,
  downloadProfitLossPdf,
  downloadTrialBalancePdf,
  fetchAccountLedgerPdfBlob,
  fetchApAgingPdfBlob,
  fetchArAgingPdfBlob,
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
  coaId?: string;
  costCenterId?: string;
  departmentId?: string;
  projectId?: string;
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
  GL: "Account Ledger",
  AR_AGING: "AR Aging",
  AP_AGING: "AP Aging",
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
    ? `${target.reportTab}:${target.isConsolidated ? "consolidated" : (target.branchId ?? "branch")}:${target.coaId ?? ""}:${target.costCenterId ?? ""}:${target.departmentId ?? ""}:${target.projectId ?? ""}:${target.dateFrom}:${target.dateTo}:${target.asOfDate}`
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
            cost_center_id: target.costCenterId,
            department_id: target.departmentId,
            project_id: target.projectId,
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

      if (target.reportTab === "CF") {
        return fetchCashFlowPdfBlob(
          {
            branch_id: target.branchId,
            date_from: target.dateFrom || undefined,
            date_to: target.dateTo || undefined,
          },
          signal,
        );
      }

      if (target.reportTab === "GL") {
        return fetchAccountLedgerPdfBlob(
          {
            coa_id: target.coaId ?? "",
            branch_id: target.branchId,
            date_from: target.dateFrom || undefined,
            date_to: target.dateTo || undefined,
            cost_center_id: target.costCenterId,
            department_id: target.departmentId,
            project_id: target.projectId,
          },
          signal,
        );
      }

      if (target.reportTab === "AR_AGING") {
        return fetchArAgingPdfBlob(
          {
            branch_id: target.branchId,
            as_of_date: target.asOfDate || undefined,
          },
          signal,
        );
      }

      return fetchApAgingPdfBlob(
        {
          branch_id: target.branchId,
          as_of_date: target.asOfDate || undefined,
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
          cost_center_id: target.costCenterId,
          department_id: target.departmentId,
          project_id: target.projectId,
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

    if (target.reportTab === "CF") {
      return downloadCashFlowPdf(
        {
          branch_id: target.branchId,
          date_from: target.dateFrom || undefined,
          date_to: target.dateTo || undefined,
        },
        target.filename,
      );
    }

    if (target.reportTab === "GL") {
      return downloadAccountLedgerPdf(
        {
          coa_id: target.coaId ?? "",
          branch_id: target.branchId,
          date_from: target.dateFrom || undefined,
          date_to: target.dateTo || undefined,
          cost_center_id: target.costCenterId,
          department_id: target.departmentId,
          project_id: target.projectId,
        },
        target.filename,
      );
    }

    if (target.reportTab === "AR_AGING") {
      return downloadArAgingPdf(
        {
          branch_id: target.branchId,
          as_of_date: target.asOfDate || undefined,
        },
        target.filename,
      );
    }

    return downloadApAgingPdf(
      {
        branch_id: target.branchId,
        as_of_date: target.asOfDate || undefined,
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
