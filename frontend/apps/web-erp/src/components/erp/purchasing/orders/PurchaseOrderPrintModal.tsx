"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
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
  return (
    <ErpDocumentPrintModal
      open={open}
      document={order}
      documentLabel="Purchase Order"
      defaultFilename="purchase-order.pdf"
      getDocumentNumber={(doc) => doc.po_number}
      getDocumentKey={(doc) =>
        [
          "po",
          doc.id,
          doc.status,
          doc.total_amount,
          doc.notes ?? "",
          doc.approved_at ?? "",
          doc.creator_signed_at ?? "",
        ].join(":")
      }
      warningBanner={
        order && !isPurchaseOrderApproved(order.status) ? (
          <p>
            This PO is still{" "}
            <span className="font-mono font-semibold">{formatEnumLabel(order.status)}</span>.
            Printed copies and PDF exports display a watermark until approved.
          </p>
        ) : undefined
      }
      fetchPdfBlobById={fetchPurchaseOrderPdfBlob}
      downloadPdfById={downloadPurchaseOrderPdf}
      onClose={onClose}
      onExited={onExited}
    />
  );
}
