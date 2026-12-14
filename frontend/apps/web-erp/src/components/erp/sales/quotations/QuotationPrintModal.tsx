"use client";

import type { RefObject } from "react";
import type { SalesQuotationDto } from "@japra/api-contract";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadSalesQuotationPdf,
  fetchSalesQuotationPdfBlob,
} from "@/lib/workspace/workspaceClient";
import { resolveQuotationWatermark } from "./quotationShareUtils";

interface QuotationPrintModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  tenantName?: string;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function QuotationPrintModal({
  open,
  quotation,
  onClose,
  onExited,
  returnFocusRef,
}: QuotationPrintModalProps) {
  const watermark = quotation ? resolveQuotationWatermark(quotation.status) : null;

  return (
    <ErpDocumentPrintModal
      open={open}
      document={quotation}
      documentLabel="Sales Quotation"
      defaultFilename="sales-quotation.pdf"
      getDocumentNumber={(doc) => doc.quotation_number}
      getDocumentKey={(doc) =>
        [
          "sq",
          doc.id,
          doc.status,
          doc.total_amount,
          doc.notes ?? "",
          doc.creator_signed_at ?? "",
        ].join(":")
      }
      warningBanner={
        quotation && watermark ? (
          <ErpWatermarkPrintWarning
            documentLabel="Sales Quotation"
            status={quotation.status}
          />
        ) : undefined
      }
      fetchPdfBlobById={fetchSalesQuotationPdfBlob}
      downloadPdfById={downloadSalesQuotationPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
