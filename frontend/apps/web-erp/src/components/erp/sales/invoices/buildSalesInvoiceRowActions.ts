import type { SalesInvoiceDto } from "@japra/api-contract";
import { CheckCircle2, Download, Printer, ShieldAlert } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildSalesInvoiceRowActionsParams {
  invoice: SalesInvoiceDto;
  isOpen: boolean;
  canVerifyAr: boolean;
  isSelfMaker: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onToggleVerify: (inv: SalesInvoiceDto) => void;
  onRequestFallback: (inv: SalesInvoiceDto) => void;
}

export function buildSalesInvoiceRowActions({
  invoice: inv,
  isOpen,
  canVerifyAr,
  isSelfMaker,
  submitting,
  isDownloading,
  onPreviewPrint,
  onDownloadPdf,
  onToggleVerify,
  onRequestFallback,
}: BuildSalesInvoiceRowActionsParams): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPreviewPrint(inv),
    },
    {
      id: "download",
      label: isDownloading ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || isDownloading,
      onSelect: () => onDownloadPdf(inv),
    },
  ];

  if (isOpen) {
    if (canVerifyAr && !isSelfMaker) {
      actions.push({
        id: "verify-ar",
        label: "Verify AR Settlement",
        icon: CheckCircle2,
        tone: "accent",
        disabled: submitting,
        onSelect: () => onToggleVerify(inv),
      });
    }

    actions.push({
      id: "escalate-fallback",
      label: "Escalate TA Fallback",
      icon: ShieldAlert,
      disabled: submitting,
      onSelect: () => onRequestFallback(inv),
    });
  }

  return actions;
}
