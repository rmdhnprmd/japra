import type { SupplierBillDto } from "@japra/api-contract";
import { Download, Pencil, Printer, Send, XCircle } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildSupplierBillRowActionsParams {
  bill: SupplierBillDto;
  canSubmit: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  onEditBill: (bill: SupplierBillDto) => void;
  onCancelBill: (bill: SupplierBillDto) => void;
  onSubmitBill: (bill: SupplierBillDto) => void;
  onPrintBill?: (bill: SupplierBillDto) => void;
  onDownloadPdfBill?: (bill: SupplierBillDto) => void;
}

export function buildSupplierBillRowActions({
  bill,
  canSubmit,
  submitting,
  downloadingPdf = false,
  onEditBill,
  onCancelBill,
  onSubmitBill,
  onPrintBill,
  onDownloadPdfBill,
}: BuildSupplierBillRowActionsParams): ErpRowActionItem[] {
  if (bill.status === "CANCELLED") {
    return [];
  }

  const actions: ErpRowActionItem[] = [];
  if (onPrintBill) {
    actions.push({
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPrintBill(bill),
    });
  }
  if (onDownloadPdfBill) {
    actions.push({
      id: "download-pdf",
      label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || downloadingPdf,
      onSelect: () => onDownloadPdfBill(bill),
    });
  }

  if (canSubmit && bill.status === "DRAFT") {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditBill(bill),
      },
      {
        id: "submit",
        label: "Submit for 3-Way Match",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => onSubmitBill(bill),
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: XCircle,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelBill(bill),
      },
    );
  }

  return actions;
}

