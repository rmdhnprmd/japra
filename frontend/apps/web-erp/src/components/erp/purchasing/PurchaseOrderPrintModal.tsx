"use client";

import type { PurchaseOrderDto } from "@japra/api-contract";
import { ErpPrintPreviewModal } from "@/components/erp/shared/ErpPrintPreviewModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { downloadPurchaseOrderPdf } from "@/lib/workspace/workspaceClient";
import { PurchaseOrderPrintDocument } from "./PurchaseOrderPrintDocument";
import { isPurchaseOrderApproved } from "./purchaseOrderShareUtils";

interface PurchaseOrderPrintModalProps {
  open: boolean;
  order: PurchaseOrderDto | null;
  tenantName: string;
  onClose: () => void;
  onExited?: () => void;
}

export function PurchaseOrderPrintModal({
  open,
  order,
  tenantName,
  onClose,
  onExited,
}: PurchaseOrderPrintModalProps) {
  return (
    <ErpPrintPreviewModal
      open={open}
      hasDocument={Boolean(order)}
      ariaLabel={order ? `Print Preview · ${order.po_number}` : "Print Preview Purchase Order"}
      documentNumber={order?.po_number ?? ""}
      title="Print Preview Purchase Order"
      subtitle="Print directly or choose Save as PDF in your browser's print dialog."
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
      onDownloadPdf={() =>
        order
          ? downloadPurchaseOrderPdf(order.id, `${order.po_number}.pdf`)
          : Promise.resolve({ ok: false })
      }
      downloadFallbackError="Failed to download the Purchase Order PDF."
      printRootId="po-print-root"
      printBodyClassName="po-printing"
      onClose={onClose}
      onExited={onExited}
    >
      {order ? <PurchaseOrderPrintDocument order={order} tenantName={tenantName} /> : null}
    </ErpPrintPreviewModal>
  );
}
