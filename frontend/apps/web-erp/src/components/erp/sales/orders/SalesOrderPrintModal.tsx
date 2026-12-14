"use client";

import type { SalesOrderDto } from "@japra/api-contract";
import type { RefObject } from "react";
import {
  ErpDocumentPrintModal,
  ErpWatermarkPrintWarning,
} from "@/components/erp/shared/print/ErpDocumentPrintModal";
import {
  downloadSalesOrderPdf,
  fetchSalesOrderPdfBlob,
} from "@/lib/workspace/workspaceClient";
import { resolveSalesOrderWatermark } from "./salesOrderUtils";

interface SalesOrderPrintModalProps {
  open: boolean;
  order: SalesOrderDto | null;
  onClose: () => void;
  onExited?: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}

export function SalesOrderPrintModal({
  open,
  order,
  onClose,
  onExited,
  returnFocusRef,
}: SalesOrderPrintModalProps) {
  const watermark = order ? resolveSalesOrderWatermark(order.status) : null;

  return (
    <ErpDocumentPrintModal
      open={open}
      document={order}
      documentLabel="Sales Order"
      defaultFilename="sales-order.pdf"
      getDocumentNumber={(doc) => doc.so_number}
      getDocumentKey={(doc) =>
        [
          "so",
          doc.id,
          doc.status,
          doc.total_amount,
          doc.notes ?? "",
          doc.approved_at ?? "",
          doc.creator_signed_at ?? "",
        ].join(":")
      }
      warningBanner={
        order && watermark ? (
          <ErpWatermarkPrintWarning documentLabel="Sales Order" status={order.status} />
        ) : undefined
      }
      fetchPdfBlobById={fetchSalesOrderPdfBlob}
      downloadPdfById={downloadSalesOrderPdf}
      onClose={onClose}
      onExited={onExited}
      returnFocusRef={returnFocusRef}
    />
  );
}
