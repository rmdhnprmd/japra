"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import { ErpDocumentPrintModal } from "@/components/erp/shared/print/ErpDocumentPrintModal";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  downloadSupplierBillPdf,
  fetchSupplierBillPdfBlob,
} from "@/lib/workspace/workspaceClient";

interface SupplierBillPrintModalProps {
  open: boolean;
  bill: SupplierBillDto | null;
  onClose: () => void;
  onExited?: () => void;
}

export function SupplierBillPrintModal({
  open,
  bill,
  onClose,
  onExited,
}: SupplierBillPrintModalProps) {
  return (
    <ErpDocumentPrintModal
      open={open}
      document={bill}
      documentLabel="Supplier Bill"
      defaultFilename="supplier-bill.pdf"
      getDocumentNumber={(doc) => doc.bill_number}
      getDocumentKey={(doc) =>
        [
          "bill",
          doc.id,
          doc.status,
          doc.total_amount,
          doc.paid_amount,
          doc.notes ?? "",
        ].join(":")
      }
      warningBanner={
        bill && (bill.status === "DRAFT" || bill.status === "CANCELLED") ? (
          <p>
            This bill is <span className="font-mono font-semibold">{formatEnumLabel(bill.status)}</span>.
            Printed copies display a watermark.
          </p>
        ) : undefined
      }
      fetchPdfBlobById={fetchSupplierBillPdfBlob}
      downloadPdfById={downloadSupplierBillPdf}
      onClose={onClose}
      onExited={onExited}
    />
  );
}

