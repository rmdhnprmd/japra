"use client";

import type { SalesQuotationDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { downloadSalesQuotationPdf } from "@/lib/workspace/workspaceClient";
import { QuotationPrintDocument } from "./QuotationPrintDocument";
import { resolveQuotationWatermark } from "./quotationShareUtils";

interface QuotationPrintModalProps {
  open: boolean;
  quotation: SalesQuotationDto | null;
  tenantName: string;
  onClose: () => void;
  onExited?: () => void;
}

export function QuotationPrintModal({
  open,
  quotation,
  tenantName,
  onClose,
  onExited,
}: QuotationPrintModalProps) {
  const watermark = quotation ? resolveQuotationWatermark(quotation.status) : null;

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(quotation)}
      ariaLabel={
        quotation
          ? `Print Preview · ${quotation.quotation_number}`
          : "Print Preview Sales Quotation"
      }
      documentNumber={quotation?.quotation_number ?? ""}
      title="Print Preview Sales Quotation"
      subtitle="Print A4 directly, save via browser print, or download the server-generated PDF."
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
      onDownloadPdf={() =>
        quotation
          ? downloadSalesQuotationPdf(quotation.id, `${quotation.quotation_number}.pdf`)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Sales Quotation PDF."
      onClose={onClose}
      onExited={onExited}
    >
      {quotation ? (
        <QuotationPrintDocument quotation={quotation} tenantName={tenantName} />
      ) : null}
    </ErpPrintPreviewModal>
  );
}
