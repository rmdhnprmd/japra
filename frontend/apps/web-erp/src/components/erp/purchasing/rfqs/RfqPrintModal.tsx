"use client";

import type { PurchaseRfqDto } from "@japra/api-contract";
import type { RefObject } from "react";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadPurchaseRfqPdf,
  fetchPurchaseRfqPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface RfqPrintModalProps {
  open: boolean;
  rfq: PurchaseRfqDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function RfqPrintModal({
  open,
  rfq,
  onClose,
  onExited,
  returnFocusRef,
}: RfqPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={rfq}
      documentLabel="Request for Quotation"
      defaultFilename="purchase-rfq.pdf"
      getDocumentNumber={(doc) => doc.rfq_number}
      getDocumentKey={(doc) =>
        `rfq:${doc.id}:${doc.status}:${doc.quoted_vendor_count}`
      }
      fetchPdfBlobById={fetchPurchaseRfqPdfBlob}
      downloadPdfById={downloadPurchaseRfqPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
