import type { SalesQuotationDto } from "@japra/api-contract";
import {
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Send,
  XCircle,
} from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { isQuotationShareable } from "./quotationShareUtils";

interface BuildQuotationRowActionsParams {
  quotation: SalesQuotationDto;
  canMutate: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onEditQuotation: (quotation: SalesQuotationDto) => void;
  onCancelQuotation: (quotation: SalesQuotationDto) => void;
  onRejectQuotation: (quotation: SalesQuotationDto) => void;
  onPrintQuotation: (quotation: SalesQuotationDto) => void;
  onDownloadPdf: (quotation: SalesQuotationDto) => void;
  onWhatsappQuotation: (quotation: SalesQuotationDto) => void;
  onEmailQuotation: (quotation: SalesQuotationDto) => void;
  onStatusTransition: (quotationId: string, status: "SENT" | "ACCEPTED" | "REJECTED") => Promise<void>;
  onConvert: (quotationId: string) => Promise<void>;
  onViewOrders: () => void;
}

export function buildQuotationRowActions({
  quotation: sq,
  canMutate,
  submitting,
  isDownloading,
  onEditQuotation,
  onCancelQuotation,
  onRejectQuotation,
  onPrintQuotation,
  onDownloadPdf,
  onWhatsappQuotation,
  onEmailQuotation,
  onStatusTransition,
  onConvert,
  onViewOrders,
}: BuildQuotationRowActionsParams): ErpRowActionItem[] {
  const isDraft = sq.status === "DRAFT";
  const shareable = isQuotationShareable(sq.status);
  const isConverted = sq.status === "CONVERTED" || Boolean(sq.converted_sales_order_id);

  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: isDraft ? "Preview Draft" : "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPrintQuotation(sq),
    },
    {
      id: "download",
      label: isDownloading ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || isDownloading,
      onSelect: () => onDownloadPdf(sq),
    },
  ];

  if (canMutate && shareable) {
    actions.push(
      {
        id: "email",
        label: "Send Email",
        icon: Mail,
        disabled: submitting,
        onSelect: () => onEmailQuotation(sq),
      },
      {
        id: "whatsapp",
        label: "Send WhatsApp",
        icon: MessageCircle,
        disabled: submitting,
        onSelect: () => onWhatsappQuotation(sq),
      },
    );
  }

  if (canMutate && isDraft) {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditQuotation(sq),
      },
      {
        id: "mark-sent",
        label: "Mark Sent",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onStatusTransition(sq.id, "SENT");
        },
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelQuotation(sq),
      },
    );
  }

  if (canMutate && sq.status === "SENT") {
    actions.push(
      {
        id: "mark-accepted",
        label: "Mark Accepted",
        icon: CheckCircle2,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onStatusTransition(sq.id, "ACCEPTED");
        },
      },
      {
        id: "mark-rejected",
        label: "Mark Rejected",
        icon: XCircle,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onRejectQuotation(sq),
      },
    );
  }

  if (canMutate && ["SENT", "ACCEPTED"].includes(sq.status) && !sq.converted_sales_order_id) {
    actions.push({
      id: "convert",
      label: "Convert to SO",
      icon: ArrowRightLeft,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onConvert(sq.id);
      },
    });
  }

  if (isConverted) {
    actions.push({
      id: "view-so",
      label: "View SO",
      icon: ExternalLink,
      tone: "accent",
      onSelect: onViewOrders,
    });
  }

  return actions;
}
