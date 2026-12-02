"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadCreditNotePdf,
  fetchCreditNotePdfBlob,
} from "@/lib/workspace/workspaceClient";

interface CreditNotePrintModalProps {
  open: boolean;
  creditNote: CreditNoteDto | null;
  onClose: () => void;
  onExited?: () => void;
}

export function CreditNotePrintModal({
  open,
  creditNote,
  onClose,
  onExited,
}: CreditNotePrintModalProps) {
  const showWatermarkWarning =
    creditNote?.status === "DRAFT" ||
    creditNote?.status === "PENDING_APPROVAL" ||
    creditNote?.status === "REJECTED";
  const filename = creditNote ? `${creditNote.cn_number}.pdf` : "credit-note.pdf";
  const documentKey = creditNote
    ? `cn:${creditNote.id}:${creditNote.status}:${creditNote.total_amount}`
    : "";

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(creditNote)}
      documentKey={documentKey}
      filename={filename}
      ariaLabel={
        creditNote ? `Print Preview · ${creditNote.cn_number}` : "Print Preview Credit Note"
      }
      documentNumber={creditNote?.cn_number ?? ""}
      title="Print Preview Credit Note"
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      printButtonLabel="Print / Save A4"
      warningBanner={
        creditNote && showWatermarkWarning ? (
          <p>
            This credit note is marked{" "}
            <span className="font-mono font-semibold">{formatEnumLabel(creditNote.status)}</span>{" "}
            and prints with a background watermark.
          </p>
        ) : undefined
      }
      fetchPdfBlob={(signal) =>
        creditNote
          ? fetchCreditNotePdfBlob(creditNote.id, signal)
          : Promise.resolve({ ok: false, error: "Credit Note is unavailable." })
      }
      onDownloadPdf={() =>
        creditNote
          ? downloadCreditNotePdf(creditNote.id, filename)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Credit Note PDF."
      onClose={onClose}
      onExited={onExited}
    />
  );
}
