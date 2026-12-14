"use client";

import type { DebitNoteDetailDto } from "@japra/api-contract";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  cancelDebitNote,
  dispatchDebitNoteReturn,
  downloadDebitNotePdf,
  fetchDebitNoteDetail,
  postDebitNoteAdjustment,
  submitDebitNote,
  updateDebitNote,
  type UpdateDebitNotePayload,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";
import {
  isDebitNoteReadyToDispatch,
  isDebitNoteReadyToPost,
} from "./debitNoteUtils";

export function useDebitNoteDetail(dnId: string) {
  const detail = useErpDocumentDetail<DebitNoteDetailDto>({
    documentId: dnId,
    fetcher: fetchDebitNoteDetail,
    errorFallback: "Failed to load Debit Note details.",
  });

  const editTarget = useOverlayTarget<DebitNoteDetailDto>();
  const submitTarget = useOverlayTarget<DebitNoteDetailDto>();
  const cancelTarget = useOverlayTarget<DebitNoteDetailDto>();
  const dispatchTarget = useOverlayTarget<DebitNoteDetailDto>();
  const postTarget = useOverlayTarget<DebitNoteDetailDto>();
  const printTarget = useOverlayTarget<DebitNoteDetailDto>();

  const debitNote = detail.data;
  const canCreate = canOperationalMutate(detail.context, "purchasing.create_po");
  const canDispatchReturn = canOperationalMutate(
    detail.context,
    "purchasing.receive_grn",
    "inventory.receive_stock",
  );
  const canPost = canOperationalMutate(
    detail.context,
    "purchasing.verify_3way",
    "finance.journal_create",
  );

  const readyToDispatch = debitNote ? isDebitNoteReadyToDispatch(debitNote) : false;
  const readyToPost = debitNote ? isDebitNoteReadyToPost(debitNote) : false;

  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<DebitNoteDetailDto>({
      downloader: (doc, filename) => downloadDebitNotePdf(doc.id, filename),
      getFilename: (doc) => `${doc.dn_number}.pdf`,
      onError: (msg) => detail.feedback.setErrorMessage(msg),
      fallbackError: "Failed to download Debit Note PDF.",
    });

  async function handleUpdateDraft(
    targetId: string,
    payload: UpdateDebitNotePayload,
  ): Promise<boolean> {
    return detail.runMutation(() => updateDebitNote(targetId, payload), {
      errorFallback: "Failed to update Debit Note draft.",
      onSuccess: async (res) => {
        detail.feedback.setNotice(
          `Draft Debit Note ${res.data?.data.dn_number ?? ""} updated.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleConfirmSubmit(): Promise<void> {
    const target = submitTarget.target;
    if (!target) return;
    await detail.runMutation(() => submitDebitNote(target.id), {
      errorFallback: "Failed to submit Debit Note for approval.",
      onSuccess: async () => {
        submitTarget.close();
        detail.feedback.setNotice(
          `${target.dn_number} submitted to Approval Inbox.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleCancelDraft(
    targetId: string,
    reason?: string,
  ): Promise<boolean> {
    return detail.runMutation(() => cancelDebitNote(targetId, reason), {
      errorFallback: "Failed to cancel Debit Note draft.",
      onSuccess: async (res) => {
        cancelTarget.close();
        detail.feedback.setNotice(
          `Draft Debit Note ${res.data?.data.dn_number ?? ""} cancelled.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleConfirmDispatch(): Promise<void> {
    const target = dispatchTarget.target;
    if (!target) return;
    await detail.runMutation(() => dispatchDebitNoteReturn(target.id), {
      errorFallback: "Failed to dispatch physical return.",
      onSuccess: async () => {
        dispatchTarget.close();
        detail.feedback.setNotice(
          `${target.dn_number} return dispatched from inventory.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleConfirmPost(): Promise<void> {
    const target = postTarget.target;
    if (!target) return;
    await detail.runMutation(() => postDebitNoteAdjustment(target.id), {
      errorFallback: "Failed to post Debit Note financial adjustment.",
      onSuccess: async () => {
        postTarget.close();
        detail.feedback.setNotice(
          `${target.dn_number} posted to Finance ledger.`,
        );
        await detail.reload();
      },
    });
  }

  return {
    ...detail,
    debitNote,
    canCreate,
    canDispatchReturn,
    canPost,
    readyToDispatch,
    readyToPost,
    downloadingPdf,
    editTarget,
    submitTarget,
    cancelTarget,
    dispatchTarget,
    postTarget,
    printTarget,
    handleUpdateDraft,
    handleConfirmSubmit,
    handleCancelDraft,
    handleConfirmDispatch,
    handleConfirmPost,
    handleDownloadPdf: () => {
      if (debitNote) return handleDownloadPdf(debitNote);
      return Promise.resolve();
    },
  };
}
