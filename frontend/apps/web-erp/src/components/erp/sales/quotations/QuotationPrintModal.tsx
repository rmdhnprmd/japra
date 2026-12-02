"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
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
}

export function QuotationPrintModal({
  open,
  quotation,
  onClose,
  onExited,
}: QuotationPrintModalProps) {
  const watermark = quotation ? resolveQuotationWatermark(quotation.status) : null;
  const filename = quotation ? `${quotation.quotation_number}.pdf` : "sales-quotation.pdf";
  const documentKey = quotation
    ? `sq:${quotation.id}:${quotation.status}:${quotation.total_amount}:${quotation.notes ?? ""}`
    : "";

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(quotation)}
      documentKey={documentKey}
      filename={filename}
      ariaLabel={
        quotation
          ? `Print Preview · ${quotation.quotation_number}`
          : "Print Preview Sales Quotation"
      }
      documentNumber={quotation?.quotation_number ?? ""}
      title="Print Preview Sales Quotation"
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      printButtonLabel="Print / Save as PDF"
      warningBanner={
        quotation && watermark ? (
          <p>
            This Sales Quotation is marked{" "}
            <span className="font-mono font-semibold">{formatEnumLabel(quotation.status)}</span>{" "}
            and displays a background watermark on prints and PDF downloads.
          </p>
        ) : undefined
      }
      fetchPdfBlob={(signal) =>
        quotation
          ? fetchSalesQuotationPdfBlob(quotation.id, signal)
          : Promise.resolve({ ok: false, error: "Sales Quotation is unavailable." })
      }
      onDownloadPdf={() =>
        quotation
          ? downloadSalesQuotationPdf(quotation.id, filename)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Sales Quotation PDF."
      onClose={onClose}
      onExited={onExited}
    />
  );
}
