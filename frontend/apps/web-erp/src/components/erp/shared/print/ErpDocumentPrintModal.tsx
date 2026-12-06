"use client";

import type { ReactNode } from "react";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import type { PdfBlobResult } from "@/lib/workspace/workspaceClient";

export interface ErpDocumentPrintModalProps<TDoc extends { id: string }> {
  open: boolean;
  document: TDoc | null;
  documentLabel: string;
  defaultFilename: string;
  getDocumentNumber: (doc: TDoc) => string;
  getDocumentKey: (doc: TDoc) => string;
  warningBanner?: ReactNode;
  printButtonLabel?: string;
  fetchPdfBlobById: (id: string, signal?: AbortSignal) => Promise<PdfBlobResult>;
  downloadPdfById: (
    id: string,
    filename: string,
  ) => Promise<{ ok: boolean; error?: string | null }>;
  onClose: () => void;
  onExited?: () => void;
}

/**
 * Standard warning banner shown when a printable PDF displays a background status watermark.
 */
export function ErpWatermarkPrintWarning({
  documentLabel,
  status,
  suffix = "and displays a background watermark on prints and PDF downloads.",
}: {
  documentLabel: string;
  status: string;
  suffix?: string;
}) {
  return (
    <p>
      This {documentLabel} is marked{" "}
      <span className="font-mono font-semibold">{formatEnumLabel(status)}</span> {suffix}
    </p>
  );
}

/**
 * Standardized printable A4 PDF preview & download modal adapter over `ErpPrintPreviewModal`.
 */
export function ErpDocumentPrintModal<TDoc extends { id: string }>({
  open,
  document,
  documentLabel,
  defaultFilename,
  getDocumentNumber,
  getDocumentKey,
  warningBanner,
  printButtonLabel = "Print / Save as PDF",
  fetchPdfBlobById,
  downloadPdfById,
  onClose,
  onExited,
}: ErpDocumentPrintModalProps<TDoc>) {
  const docNumber = document ? getDocumentNumber(document) : "";
  const filename = document ? `${docNumber}.pdf` : defaultFilename;

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(document)}
      documentKey={document ? getDocumentKey(document) : ""}
      filename={filename}
      ariaLabel={
        document ? `Print Preview · ${docNumber}` : `Print Preview ${documentLabel}`
      }
      documentNumber={docNumber}
      title={`Print Preview ${documentLabel}`}
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      printButtonLabel={printButtonLabel}
      warningBanner={warningBanner}
      fetchPdfBlob={(signal) =>
        document
          ? fetchPdfBlobById(document.id, signal)
          : Promise.resolve({ ok: false, error: `${documentLabel} is unavailable.` })
      }
      onDownloadPdf={() =>
        document ? downloadPdfById(document.id, filename) : Promise.resolve({ ok: false })
      }
      downloadFallbackError={`Failed to download the ${documentLabel} PDF.`}
      onClose={onClose}
      onExited={onExited}
    />
  );
}
