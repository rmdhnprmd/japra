import type { PurchaseOrderDto } from "@japra/api-contract";
import {
  Copy,
  Download,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Receipt,
  Send,
  XCircle,
} from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";

const BILLABLE_OR_CLOSABLE_STATUSES = new Set([
  "APPROVED",
  "PARTIALLY_RECEIVED",
  "FULLY_RECEIVED",
]);

interface BuildPurchaseOrderRowActionsParams {
  order: PurchaseOrderDto;
  canSubmit: boolean;
  submitting: boolean;
  downloadingPdf?: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onClosePo?: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onDownloadPdfPo?: (order: PurchaseOrderDto) => void;
  onDuplicatePo?: (order: PurchaseOrderDto) => void;
  onCreateBillPo?: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function buildPurchaseOrderRowActions({
  order,
  canSubmit,
  submitting,
  downloadingPdf = false,
  onEditPo,
  onCancelPo,
  onClosePo,
  onPrintPo,
  onDownloadPdfPo,
  onDuplicatePo,
  onCreateBillPo,
  onWhatsappPo,
  onEmailPo,
  onSubmitPo,
}: BuildPurchaseOrderRowActionsParams): ErpRowActionItem[] {
  if (order.status === "CANCELLED") {
    return [];
  }

  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPrintPo(order),
    },
  ];

  if (onDownloadPdfPo) {
    actions.push({
      id: "download-pdf",
      label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || downloadingPdf,
      onSelect: () => onDownloadPdfPo(order),
    });
  }

  if (canSubmit && onDuplicatePo) {
    actions.push({
      id: "duplicate",
      label: "Duplicate PO",
      icon: Copy,
      disabled: submitting,
      onSelect: () => onDuplicatePo(order),
    });
  }

  if (isPurchaseOrderApproved(order.status)) {
    actions.push(
      {
        id: "email",
        label: "Send Email",
        icon: Mail,
        disabled: submitting,
        onSelect: () => onEmailPo(order),
      },
      {
        id: "whatsapp",
        label: "Send WhatsApp",
        icon: MessageCircle,
        disabled: submitting,
        onSelect: () => onWhatsappPo(order),
      },
    );
  }

  if (canSubmit && BILLABLE_OR_CLOSABLE_STATUSES.has(order.status)) {
    if (onCreateBillPo) {
      actions.push({
        id: "create-bill",
        label: "Create Supplier Bill",
        icon: Receipt,
        tone: "accent",
        disabled: submitting,
        onSelect: () => onCreateBillPo(order),
      });
    }
    if (onClosePo) {
      actions.push({
        id: "close",
        label: "Close PO",
        icon: Lock,
        disabled: submitting,
        onSelect: () => onClosePo(order),
      });
    }
  }

  if (canSubmit && order.status === "DRAFT") {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditPo(order),
      },
      {
        id: "submit",
        label: "Submit for Approval",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onSubmitPo(order.id);
        },
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: XCircle,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelPo(order),
      },
    );
  }

  return actions;
}
