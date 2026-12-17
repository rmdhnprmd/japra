"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadStockOpnamePdf,
  fetchStockOpnamePdfBlob,
} from "@/lib/workspace/workspaceClient";

interface OpnamePrintModalProps {
  open: boolean;
  opname: StockOpnameDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function OpnamePrintModal({
  open,
  opname,
  onClose,
  onExited,
  returnFocusRef,
}: OpnamePrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={opname}
      documentLabel="Stock Opname"
      defaultFilename="stock-opname.pdf"
      getDocumentNumber={(doc) => doc.opname_number}
      getDocumentKey={(doc) => `opn:${doc.id}:${doc.status}:${doc.lines.length}`}
      warningBanner={
        opname && (opname.status === "CANCELLED" || opname.status === "REJECTED") ? (
          <ErpWatermarkPrintWarning documentLabel="Stock Opname" status={opname.status} />
        ) : undefined
      }
      fetchPdfBlobById={fetchStockOpnamePdfBlob}
      downloadPdfById={downloadStockOpnamePdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
