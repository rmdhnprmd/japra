"use client";

import type { SupplierBillDto } from "@japra/api-contract";
import {
  ErpDraftCancelModal,
  type ErpDraftCancelSummary,
} from "@/components/erp/shared/documents/ErpDraftCancelModal";
import type { ErpSheetSummaryItem } from "@/components/erp/shared/overlays/ErpSheetModal";

function buildExtraSummaryItem(
  bill: SupplierBillDto,
): ErpSheetSummaryItem | undefined {
  const vendorInvoiceNo = bill.vendor_invoice_no?.trim();
  if (vendorInvoiceNo) {
    return {
      label: "Vendor Invoice",
      value: vendorInvoiceNo,
      mono: true,
      tone: "muted",
    };
  }

  const poNumber = bill.po_number?.trim();
  if (poNumber) {
    return {
      label: "Source PO",
      value: poNumber,
      mono: true,
      tone: "muted",
    };
  }

  return undefined;
}

/**
 * Maps a draft Supplier Bill into the Quiet Luxury summary descriptor expected
 * by `ErpDraftCancelModal`.
 */
export function buildSupplierBillCancelSummary(
  bill: SupplierBillDto | null | undefined,
): ErpDraftCancelSummary | null {
  if (!bill) return null;

  return {
    id: bill.id,
    documentNumber: bill.bill_number,
    documentLabel: "Supplier Bill",
    shortLabel: "Bill",
    partyName: bill.supplier_name?.trim() || "Supplier",
    branchName: bill.branch_name?.trim() || "Branch",
    lineCount: bill.lines.length,
    totalAmount: bill.total_amount,
    lockDescription: "locked from editing or 3-Way Match submission",
    extraSummaryItem: buildExtraSummaryItem(bill),
  };
}

interface SupplierBillCancelModalProps {
  open: boolean;
  bill: SupplierBillDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (billId: string) => Promise<boolean>;
}

/**
 * Quiet-luxury confirmation sheet for cancelling a draft Supplier Bill.
 */
export function SupplierBillCancelModal({
  open,
  bill,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: SupplierBillCancelModalProps) {
  return (
    <ErpDraftCancelModal
      open={open}
      summary={buildSupplierBillCancelSummary(bill)}
      titleId="supplier-bill-cancel-modal-title"
      submitting={submitting}
      errorMessage={errorMessage}
      onClose={onClose}
      onExited={onExited}
      onConfirm={onConfirm}
    />
  );
}
