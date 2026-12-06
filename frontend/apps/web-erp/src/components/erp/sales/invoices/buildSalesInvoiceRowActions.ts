import type { SalesInvoiceDto } from "@japra/api-contract";
import { Ban, CheckCircle2, Download, FileCheck2, Printer, ShieldAlert } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildSalesInvoiceRowActionsParams {
  invoice: SalesInvoiceDto;
  isOpen: boolean;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  isSelfMaker: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onIssueInvoice: (inv: SalesInvoiceDto) => void;
  onCancelDraft: (inv: SalesInvoiceDto) => void;
  onToggleVerify: (inv: SalesInvoiceDto) => void;
  onRequestFallback: (inv: SalesInvoiceDto) => void;
}

export function buildSalesInvoiceRowActions({
  invoice: inv,
  isOpen,
  canCreateInvoice,
  canVerifyAr,
  isSelfMaker,
  submitting,
  isDownloading,
  onPreviewPrint,
  onDownloadPdf,
  onIssueInvoice,
  onCancelDraft,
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

  if (inv.status === "DRAFT" && canCreateInvoice) {
    actions.push({
      id: "issue",
      label: "Issue Invoice",
      icon: FileCheck2,
      tone: "accent",
      disabled: submitting,
      onSelect: () => onIssueInvoice(inv),
    });
    actions.push({
      id: "cancel-draft",
      label: "Cancel Draft",
      icon: Ban,
      tone: "danger",
      disabled: submitting,
      onSelect: () => onCancelDraft(inv),
    });
  }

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
