import type { DebitNoteDto } from "@japra/api-contract";
import {
  Ban,
  CheckCircle2,
  Download,
  PackageMinus,
  Pencil,
  Printer,
  Send,
} from "lucide-react";
import type { ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import {
  isDebitNoteReadyToDispatch,
  isDebitNoteReadyToPost,
  resolveDebitNotePrintLabel,
} from "./debitNoteUtils";

interface BuildDebitNoteRowActionsParams {
  debitNote: DebitNoteDto;
  canCreate: boolean;
  canDispatchReturn: boolean;
  canPost: boolean;
  submitting: boolean;
  downloadingPdf: boolean;
  onPreviewPrint: (dn: DebitNoteDto) => void;
  onDownloadPdf: (dn: DebitNoteDto) => void;
  onEditDn: (dn: DebitNoteDto) => void;
  onSubmitDn: (dnId: string) => Promise<void>;
  onCancelDn: (dn: DebitNoteDto) => void;
  onDispatchReturn: (dnId: string) => Promise<void>;
  onPostAdjustment: (dnId: string) => Promise<void>;
}

export function buildDebitNoteRowActions({
  debitNote: dn,
  canCreate,
  canDispatchReturn,
  canPost,
  submitting,
  downloadingPdf,
  onPreviewPrint,
  onDownloadPdf,
  onEditDn,
  onSubmitDn,
  onCancelDn,
  onDispatchReturn,
  onPostAdjustment,
}: BuildDebitNoteRowActionsParams): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: resolveDebitNotePrintLabel(dn.status),
      icon: Printer,
      disabled: submitting,
      onSelect: () => onPreviewPrint(dn),
    },
    {
      id: "download",
      label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || downloadingPdf,
      onSelect: () => onDownloadPdf(dn),
    },
  ];

  if (canCreate && dn.status === "DRAFT") {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: () => onEditDn(dn),
      },
      {
        id: "submit",
        label: "Submit for Approval",
        icon: Send,
        tone: "accent",
        disabled: submitting,
        onSelect: () => {
          void onSubmitDn(dn.id);
        },
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: submitting,
        onSelect: () => onCancelDn(dn),
      },
    );
  }

  if (canDispatchReturn && isDebitNoteReadyToDispatch(dn)) {
    actions.push({
      id: "dispatch-return",
      label: "Dispatch Physical Return",
      icon: PackageMinus,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onDispatchReturn(dn.id);
      },
    });
  }

  if (canPost && isDebitNoteReadyToPost(dn)) {
    actions.push({
      id: "post-adjustment",
      label: "Post Adjustment GL",
      icon: CheckCircle2,
      tone: "accent",
      disabled: submitting,
      onSelect: () => {
        void onPostAdjustment(dn.id);
      },
    });
  }

  return actions;
}

export function buildDebitNoteDetailOverflowActions({
  debitNote,
  canCreate,
  submitting,
  downloadingPdf,
  onPreviewPrint,
  onDownloadPdf,
  onEditDraft,
  onCancelDraft,
}: {
  debitNote: DebitNoteDto;
  canCreate: boolean;
  submitting: boolean;
  downloadingPdf: boolean;
  onPreviewPrint: () => void;
  onDownloadPdf: () => void;
  onEditDraft: () => void;
  onCancelDraft: () => void;
}): ErpRowActionItem[] {
  const actions: ErpRowActionItem[] = [
    {
      id: "print",
      label: resolveDebitNotePrintLabel(debitNote.status),
      icon: Printer,
      disabled: submitting,
      onSelect: onPreviewPrint,
    },
    {
      id: "download",
      label: downloadingPdf ? "Downloading PDF..." : "Download PDF",
      icon: Download,
      disabled: submitting || downloadingPdf,
      onSelect: onDownloadPdf,
    },
  ];
  if (canCreate && debitNote.status === "DRAFT") {
    actions.push(
      {
        id: "edit",
        label: "Edit Draft",
        icon: Pencil,
        disabled: submitting,
        onSelect: onEditDraft,
      },
      {
        id: "cancel",
        label: "Cancel Draft",
        icon: Ban,
        tone: "danger",
        disabled: submitting,
        onSelect: onCancelDraft,
      },
    );
  }
  return actions;
}
