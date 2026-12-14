import type { SalesInvoiceDto } from "@japra/api-contract";
import { Ban, CheckCircle2, Download, FileCheck2, Printer, RotateCcw, ShieldAlert } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildSalesInvoiceRowActionsParams {
  invoice: SalesInvoiceDto;
  isOpen: boolean;
  canCreateInvoice: boolean;
  canVerifyAr: boolean;
  canCreateCreditNote: boolean;
  canRequestFallback: boolean;
  isSelfMaker: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (inv: SalesInvoiceDto) => void;
  onDownloadPdf: (inv: SalesInvoiceDto) => void;
  onIssueInvoice: (inv: SalesInvoiceDto) => void;
  onCancelDraft: (inv: SalesInvoiceDto) => void;
  onToggleVerify: (inv: SalesInvoiceDto) => void;
  onRequestFallback: (inv: SalesInvoiceDto) => void;
  onCreateCreditNote: (inv: SalesInvoiceDto) => void;
}

export function buildSalesInvoiceRowActions({
  invoice: inv,
  isOpen,
  canCreateInvoice,
  canVerifyAr,
  canCreateCreditNote,
  canRequestFallback,
  isSelfMaker,
  submitting,
  isDownloading,
  onPreviewPrint,
  onDownloadPdf,
  onIssueInvoice,
  onCancelDraft,
  onToggleVerify,
  onRequestFallback,
  onCreateCreditNote,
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

    if (canRequestFallback) {
      actions.push({
        id: "escalate-fallback",
        label: "Escalate to Tenant Admin",
        icon: ShieldAlert,
        disabled: submitting,
        onSelect: () => onRequestFallback(inv),
      });
    }
  }

  if (canCreateCreditNote && inv.status !== "DRAFT" && inv.status !== "VOIDED") {
    actions.push({
      id: "create-cn",
      label: "Create Credit Note",
      icon: RotateCcw,
      disabled: submitting,
      onSelect: () => onCreateCreditNote(inv),
    });
  }

  return actions;
}
