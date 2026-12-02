import type { CreditNoteDto } from "@japra/api-contract";
import { CheckCircle2, Download, Printer, Send } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildCreditNoteRowActionsParams {
  creditNote: CreditNoteDto;
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (cn: CreditNoteDto) => void;
  onDownloadPdf: (cn: CreditNoteDto) => void;
  onSubmitCn: (cnId: string) => Promise<void>;
  onPostReversal: (cnId: string) => Promise<void>;
}

export function buildCreditNoteRowActions({
  creditNote: cn,
  canCreate,
  canPost,
  submitting,
  isDownloading,
  onPreviewPrint,
  onDownloadPdf,
  onSubmitCn,
  onPostReversal,
}: BuildCreditNoteRowActionsParams): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: "Print / PDF",
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPreviewPrint(cn),
    },
    {
      id: "download",
      label: isDownloading ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || isDownloading,
      onSelect: () => onDownloadPdf(cn),
    },
  ];

  if (canCreate && cn.status === "DRAFT") {
    actions.push({
      id: "submit",
      label: "Submit for Approval",
      icon: Send,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onSubmitCn(cn.id);
      },
    });
  }

  if (canPost && cn.status === "APPROVED") {
    actions.push({
      id: "post",
      label: "Post AR Reversal GL",
      icon: CheckCircle2,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onPostReversal(cn.id);
      },
    });
  }

  return actions;
}
