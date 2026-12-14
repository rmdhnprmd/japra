"use client";

import type { GoodsReceivedNoteDto } from "@japra/api-contract";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
import { downloadGrnPdf, fetchGrnPdfBlob } from "@/lib/workspace/workspaceClient";

interface GrnPrintModalProps {
  open: boolean;
  grn: GoodsReceivedNoteDto | null;
  onClose: () => void;
  onExited?: () => void;
}

export function GrnPrintModal({
  open,
  grn,
  onClose,
  onExited,
}: GrnPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={grn}
      documentLabel="Goods Received Note"
      defaultFilename="grn.pdf"
      getDocumentNumber={(doc) => doc.grn_number}
      getDocumentKey={(doc) =>
        ["grn", doc.id, doc.status, doc.reversed_at ?? "", doc.notes ?? ""].join(":")
      }
      warningBanner={
        grn && grn.status === "REVERSED" ? (
          <p>
            This GRN has been <span className="font-mono font-semibold">REVERSED</span>. Printed
            copies display a reversal watermark.
          </p>
        ) : undefined
      }
      fetchPdfBlobById={fetchGrnPdfBlob}
      downloadPdfById={downloadGrnPdf}
      onClose={onClose}
      onExited={onExited}
    />
  );
}

