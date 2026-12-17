"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadStockAdjustmentPdf,
  fetchStockAdjustmentPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface AdjustmentPrintModalProps {
  open: boolean;
  adjustment: StockAdjustmentDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function AdjustmentPrintModal({
  open,
  adjustment,
  onClose,
  onExited,
  returnFocusRef,
}: AdjustmentPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={adjustment}
      documentLabel="Stock Adjustment"
      defaultFilename="stock-adjustment.pdf"
      getDocumentNumber={(doc) => doc.adjustment_number}
      getDocumentKey={(doc) => `adj:${doc.id}:${doc.status}:${doc.lines.length}`}
      warningBanner={
        adjustment && adjustment.status === "CANCELLED" ? (
          <ErpWatermarkPrintWarning
            documentLabel="Stock Adjustment"
            status={adjustment.status}
          />
        ) : undefined
      }
      fetchPdfBlobById={fetchStockAdjustmentPdfBlob}
      downloadPdfById={downloadStockAdjustmentPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
