"use client";

import type { PurchaseRequisitionDto } from "@japra/api-contract";
import type { RefObject } from "react";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadPurchaseRequisitionPdf,
  fetchPurchaseRequisitionPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface RequisitionPrintModalProps {
  open: boolean;
  requisition: PurchaseRequisitionDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function RequisitionPrintModal({
  open,
  requisition,
  onClose,
  onExited,
  returnFocusRef,
}: RequisitionPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={requisition}
      documentLabel="Purchase Requisition"
      defaultFilename="purchase-requisition.pdf"
      getDocumentNumber={(doc) => doc.pr_number}
      getDocumentKey={(doc) => `pr:${doc.id}:${doc.status}:${doc.estimated_total}`}
      fetchPdfBlobById={fetchPurchaseRequisitionPdfBlob}
      downloadPdfById={downloadPurchaseRequisitionPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
