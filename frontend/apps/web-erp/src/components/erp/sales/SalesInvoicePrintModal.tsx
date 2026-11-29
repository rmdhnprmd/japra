"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { downloadSalesInvoicePdf } from "@/lib/workspace/workspaceClient";
import { SalesInvoicePrintDocument } from "./SalesInvoicePrintDocument";

interface SalesInvoicePrintModalProps {
  open: boolean;
  invoice: SalesInvoiceDto | null;
  onClose: () => void;
  onExited?: () => void;
}

export function SalesInvoicePrintModal({
  open,
  invoice,
  onClose,
  onExited,
}: SalesInvoicePrintModalProps) {
  const showWatermarkWarning =
    invoice?.status === "DRAFT" || invoice?.status === "VOIDED";

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(invoice)}
      ariaLabel={
        invoice ? `Print Preview · ${invoice.invoice_number}` : "Print Preview Sales Invoice"
      }
      documentNumber={invoice?.invoice_number ?? ""}
      title="Print Preview Sales Invoice"
      subtitle="Print A4 directly, save via browser print, or download the server-generated PDF."
      printButtonLabel="Print / Save A4"
      warningBanner={
        invoice && showWatermarkWarning ? (
          <p>
            This invoice is marked{" "}
            <span className="font-mono font-semibold">{formatEnumLabel(invoice.status)}</span> and
            prints with a background watermark.
          </p>
        ) : undefined
      }
      onDownloadPdf={() =>
        invoice
          ? downloadSalesInvoicePdf(invoice.id, `${invoice.invoice_number}.pdf`)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Sales Invoice PDF."
      onClose={onClose}
      onExited={onExited}
    >
      {invoice ? <SalesInvoicePrintDocument invoice={invoice} /> : null}
    </ErpPrintPreviewModal>
  );
}
