import type { PurchaseOrderDto } from "@japra/api-contract";
import {
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { isPurchaseOrderApproved } from "../purchaseOrderShareUtils";

interface BuildPurchaseOrderRowActionsParams {
  order: PurchaseOrderDto;
  canSubmit: boolean;
  submitting: boolean;
  onEditPo: (order: PurchaseOrderDto) => void;
  onCancelPo: (order: PurchaseOrderDto) => void;
  onPrintPo: (order: PurchaseOrderDto) => void;
  onWhatsappPo: (order: PurchaseOrderDto) => void;
  onEmailPo: (order: PurchaseOrderDto) => void;
  onSubmitPo: (poId: string) => Promise<void>;
}

export function buildPurchaseOrderRowActions({
  order,
  canSubmit,
  submitting,
  onEditPo,
  onCancelPo,
  onPrintPo,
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
