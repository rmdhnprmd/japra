"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/print/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadPurchaseOrderPdf,
  fetchPurchaseOrderPdfBlob,
} from "@/lib/workspace/workspaceClient";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";

interface PurchaseOrderPrintModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  tenantName?: string;
  onClose: () => void;
  onExited?: () => void;
}

export function PurchaseOrderPrintModal({
  open,
  order,
  onClose,
  onExited,
}: PurchaseOrderPrintModalProps) {
  const filename = order ? `${order.po_number}.pdf` : "purchase-order.pdf";
  const documentKey = order
    ? `po:${order.id}:${order.status}:${order.total_amount}:${order.notes ?? ""}:${order.approved_at ?? ""}`
    : "";

  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(order)}
      documentKey={documentKey}
      filename={filename}
      ariaLabel={order ? `Print Preview · ${order.po_number}` : "Print Preview Purchase Order"}
      documentNumber={order?.po_number ?? ""}
      title="Print Preview Purchase Order"
      subtitle="Exact A4 PDF preview — print directly or download the identical file."
      printButtonLabel="Print / Save as PDF"
      warningBanner={
        order && !isPurchaseOrderApproved(order.status) ? (
          <p>
            This PO is still{" "}
            <span className="font-mono font-semibold">{formatEnumLabel(order.status)}</span>.
            Printed copies and PDF exports display a watermark until approved.
          </p>
        ) : undefined
      }
      fetchPdfBlob={(signal) =>
        order
          ? fetchPurchaseOrderPdfBlob(order.id, signal)
          : Promise.resolve({ ok: false, error: "Purchase Order is unavailable." })
      }
      onDownloadPdf={() =>
        order
          ? downloadPurchaseOrderPdf(order.id, filename)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Purchase Order PDF."
      onClose={onClose}
      onExited={onExited}
    />
  );
}
