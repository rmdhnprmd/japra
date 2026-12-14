"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadCreditNotePdf,
  fetchCreditNotePdfBlob,
} from "@/lib/workspace/workspaceClient";

interface CreditNotePrintModalProps {
  open: boolean;
  creditNote: CreditNoteDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function CreditNotePrintModal({
  open,
  creditNote,
  onClose,
  onExited,
  returnFocusRef,
}: CreditNotePrintModalProps) {
  const showWatermarkWarning =
    creditNote?.status === "DRAFT" ||
    creditNote?.status === "PENDING_APPROVAL" ||
    creditNote?.status === "REJECTED" ||
    creditNote?.status === "CANCELLED";

  return (
    <ErpDocumentPrintModal
      open={open}
      document={creditNote}
      documentLabel="Credit Note"
      defaultFilename="credit-note.pdf"
      getDocumentNumber={(doc) => doc.cn_number}
      getDocumentKey={(doc) => `cn:${doc.id}:${doc.status}:${doc.total_amount}`}
      warningBanner={
        creditNote && showWatermarkWarning ? (
          <ErpWatermarkPrintWarning
            documentLabel="credit note"
            status={creditNote.status}
            suffix="and prints with a background watermark."
          />
        ) : undefined
      }
      fetchPdfBlobById={fetchCreditNotePdfBlob}
      downloadPdfById={downloadCreditNotePdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
