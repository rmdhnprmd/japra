"use client";

import type { BranchTransferDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadBranchTransferPdf,
  fetchBranchTransferPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface TransferPrintModalProps {
  open: boolean;
  transfer: BranchTransferDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function TransferPrintModal({
  open,
  transfer,
  onClose,
  onExited,
  returnFocusRef,
}: TransferPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={transfer}
      documentLabel="Branch Transfer"
      defaultFilename="branch-transfer.pdf"
      getDocumentNumber={(doc) => doc.transfer_number}
      getDocumentKey={(doc) => `trf:${doc.id}:${doc.status}:${doc.received_at ?? ""}`}
      warningBanner={
        transfer?.status === "CANCELLED" ? (
          <ErpWatermarkPrintWarning documentLabel="Branch Transfer" status={transfer.status} />
        ) : undefined
      }
      fetchPdfBlobById={fetchBranchTransferPdfBlob}
      downloadPdfById={downloadBranchTransferPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
