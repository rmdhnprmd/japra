"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadSalesInvoicePdf,
  fetchSalesInvoicePdfBlob,
} from "@/lib/workspace/workspaceClient";

interface SalesInvoicePrintModalProps {
  open: boolean;
  invoice: SalesInvoiceDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function SalesInvoicePrintModal({
  open,
  invoice,
  onClose,
  onExited,
  returnFocusRef,
}: SalesInvoicePrintModalProps) {
  const showWatermarkWarning =
    invoice?.status === "DRAFT" ||
    invoice?.status === "VOIDED" ||
    invoice?.status === "OVERDUE";

  return (
    <ErpDocumentPrintModal
      open={open}
      document={invoice}
      documentLabel="Sales Invoice"
      defaultFilename="sales-invoice.pdf"
      getDocumentNumber={(doc) => doc.invoice_number}
      getDocumentKey={(doc) =>
        `inv:${doc.id}:${doc.status}:${doc.total_amount}:${doc.paid_amount}:${doc.credited_amount}`
      }
      warningBanner={
        invoice && showWatermarkWarning ? (
          <ErpWatermarkPrintWarning
            documentLabel="invoice"
            status={invoice.status}
            suffix="and prints with a background watermark."
          />
        ) : undefined
      }
      fetchPdfBlobById={fetchSalesInvoicePdfBlob}
      downloadPdfById={downloadSalesInvoicePdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
