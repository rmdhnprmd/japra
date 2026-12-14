"use client";

import type { ApPaymentDto } from "@japra/api-contract";
import type { RefObject } from "react";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadApPaymentPdf,
  fetchApPaymentPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface ApPaymentPrintModalProps {
  open: boolean;
  payment: ApPaymentDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function ApPaymentPrintModal({
  open,
  payment,
  onClose,
  onExited,
  returnFocusRef,
}: ApPaymentPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={payment}
      documentLabel="AP Payment"
      defaultFilename="ap-payment.pdf"
      getDocumentNumber={(doc) => doc.payment_number}
      getDocumentKey={(doc) =>
        `apy:${doc.id}:${doc.status}:${doc.paid_amount}:${doc.unallocated_amount}`
      }
      fetchPdfBlobById={fetchApPaymentPdfBlob}
      downloadPdfById={downloadApPaymentPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
