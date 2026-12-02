"use client";

import type { SalesInvoiceDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadSalesInvoicePdf,
  fetchSalesInvoicePdfBlob,
} from "@/lib/workspace/workspaceClient";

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
    invoice?.status === "DRAFT" ||
    invoice?.status === "VOIDED" ||
    invoice?.status === "OVERDUE";
  const filename = invoice ? `${invoice.invoice_number}.pdf` : "sales-invoice.pdf";
  const documentKey = invoice
    ? `inv:${invoice.id}:${invoice.status}:${invoice.total_amount}:${invoice.paid_amount}:${invoice.credited_amount}`
    : "";

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(invoice)}
      documentKey={documentKey}
      filename={filename}
      ariaLabel={
        invoice ? `Print Preview · ${invoice.invoice_number}` : "Print Preview Sales Invoice"
      }
      documentNumber={invoice?.invoice_number ?? ""}
      title="Print Preview Sales Invoice"
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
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
      fetchPdfBlob={(signal) =>
        invoice
          ? fetchSalesInvoicePdfBlob(invoice.id, signal)
          : Promise.resolve({ ok: false, error: "Sales Invoice is unavailable." })
      }
      onDownloadPdf={() =>
        invoice
          ? downloadSalesInvoicePdf(invoice.id, filename)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Sales Invoice PDF."
      onClose={onClose}
      onExited={onExited}
    />
  );
}
