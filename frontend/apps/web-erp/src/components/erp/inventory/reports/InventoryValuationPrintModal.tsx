"use client";

import { useCallback } from "react";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import {
  downloadInventoryValuationPdf,
  fetchInventoryValuationPdfBlob,
  type PdfBlobResult,
} from "@/lib/workspace/workspaceClient";

export interface InventoryValuationPdfPreviewTarget {
  branchId?: string;
  scopeLabel: string;
  asOfDate: string;
  q?: string;
  filename: string;
}

interface InventoryValuationPrintModalProps {
  open: boolean;
  target: InventoryValuationPdfPreviewTarget | null;
  onClose: () => void;
  onExited?: () => void;
}

/**
 * Reusable A4 PDF preview modal for the Inventory Valuation report.
 */
export function InventoryValuationPrintModal({
  open,
  target,
  onClose,
  onExited,
}: InventoryValuationPrintModalProps) {
  const documentKey = target
    ? `valuation:${target.branchId ?? "all"}:${target.asOfDate}:${target.q ?? ""}`
    : "";

  const fetchPdfBlob = useCallback(
    async (signal?: AbortSignal): Promise<PdfBlobResult> => {
      if (!target) {
        return { ok: false, error: "No report selected." };
      }

      return fetchInventoryValuationPdfBlob(
        {
          branch_id: target.branchId,
          as_of_date: target.asOfDate || undefined,
          q: target.q || undefined,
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

    return downloadInventoryValuationPdf(
      {
        branch_id: target.branchId,
        as_of_date: target.asOfDate || undefined,
        q: target.q || undefined,
      },
      target.filename,
    );
  }, [target]);

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={target !== null}
      documentKey={documentKey}
      filename={target?.filename ?? "inventory-valuation-report.pdf"}
      ariaLabel="Inventory Valuation A4 PDF print preview"
      documentNumber={target ? `${target.scopeLabel} · As of ${target.asOfDate || "Today"}` : ""}
      title="Print Inventory Valuation"
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      fetchPdfBlob={fetchPdfBlob}
      onDownloadPdf={handleDownloadPdf}
      downloadFallbackError="Failed to load Inventory Valuation PDF."
      onClose={onClose}
      onExited={onExited}
    />
  );
}
