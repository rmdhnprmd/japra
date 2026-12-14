"use client";

import type { DebitNoteDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadDebitNotePdf,
  fetchDebitNotePdfBlob,
} from "@/lib/workspace/workspaceClient";

interface DebitNotePrintModalProps {
  open: boolean;
  debitNote: DebitNoteDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function DebitNotePrintModal({
  open,
  debitNote,
  onClose,
  onExited,
  returnFocusRef,
}: DebitNotePrintModalProps) {
  const showWatermarkWarning =
    debitNote?.status === "DRAFT" ||
    debitNote?.status === "PENDING_APPROVAL" ||
    debitNote?.status === "REJECTED" ||
    debitNote?.status === "CANCELLED";

  return (
    <ErpDocumentPrintModal
      open={open}
      document={debitNote}
      documentLabel="Debit Note"
      defaultFilename="debit-note.pdf"
      getDocumentNumber={(doc) => doc.dn_number}
      getDocumentKey={(doc) =>
        `dn:${doc.id}:${doc.status}:${doc.total_amount}:${doc.notes ?? ""}`
      }
      warningBanner={
        debitNote && showWatermarkWarning ? (
          <ErpWatermarkPrintWarning
            documentLabel="debit note"
            status={debitNote.status}
            suffix="and prints with a background watermark."
          />
        ) : undefined
      }
      fetchPdfBlobById={fetchDebitNotePdfBlob}
      downloadPdfById={downloadDebitNotePdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
