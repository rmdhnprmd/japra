import type { CreditNoteDto } from "@japra/api-contract";
import { Ban, CheckCircle2, Download, Pencil, Printer, Send } from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";

interface BuildCreditNoteRowActionsParams {
  creditNote: CreditNoteDto;
  canCreate: boolean;
  canPost: boolean;
  submitting: boolean;
  isDownloading: boolean;
  onPreviewPrint: (cn: CreditNoteDto) => void;
  onDownloadPdf: (cn: CreditNoteDto) => void;
  onEditCn: (cn: CreditNoteDto) => void;
  onSubmitCn: (cnId: string) => Promise<void>;
  onCancelCn: (cn: CreditNoteDto) => void;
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
  onEditCn,
  onSubmitCn,
  onCancelCn,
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
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditCn(cn),
      },
      {
        id: "submit",
        label: "Submit for Approval",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onSubmitCn(cn.id);
        },
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelCn(cn),
      },
    );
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
