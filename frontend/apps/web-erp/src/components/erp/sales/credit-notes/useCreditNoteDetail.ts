"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { useMemo, useState } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import type { UpdateDraftCreditNotePayload } from "@/components/erp/sales/credit-notes/CreditNoteEditModal";
import {
  cancelCreditNote,
  downloadCreditNotePdf,
  fetchCreditNoteDetail,
  postCreditNoteReversal,
  submitCreditNote,
  updateCreditNote,
} from "@/lib/workspace/workspaceClient";

export function useCreditNoteDetail(cnId: string) {
  const detail = useErpDocumentDetail<CreditNoteDetailDto>({
    documentId: cnId,
    fetcher: fetchCreditNoteDetail,
    errorFallback: "Failed to load Credit Note details.",
  });

  const editTarget = useOverlayTarget<CreditNoteDetailDto>();
  const submitTarget = useOverlayTarget<CreditNoteDetailDto>();
  const cancelTarget = useOverlayTarget<CreditNoteDetailDto>();
  const postTarget = useOverlayTarget<CreditNoteDetailDto>();
  const printTarget = useOverlayTarget<CreditNoteDetailDto>();
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const creditNote = detail.data;
  const canSubmit = canOperationalMutate(detail.context, "sales.create_order");
  const canPost = canOperationalMutate(
    detail.context,
    "sales.verify_ar",
    "finance.journal_create",
  );

  const needsPhysicalReceipt = useMemo(
    () =>
      creditNote
        ? creditNote.lines.some(
            (l) =>
              l.return_condition === "AVAILABLE" ||
              l.return_condition === "DAMAGED_QUARANTINE",
          )
        : false,
    [creditNote],
  );

  const isReadyToPost = Boolean(
    creditNote &&
      creditNote.status === "APPROVED" &&
      (!needsPhysicalReceipt || Boolean(creditNote.return_received_at)),
  );

  const subtotal = useMemo(
    () =>
      creditNote ? creditNote.lines.reduce((sum, l) => sum + l.qty * l.unit_price, 0) : 0,
    [creditNote],
  );
  const { taxAmount } = useMemo(
    () => computeDocumentCardAmounts(creditNote?.total_amount ?? 0, subtotal),
    [creditNote?.total_amount, subtotal],
  );

  async function handleUpdateDraft(
    targetId: string,
    payload: UpdateDraftCreditNotePayload,
  ): Promise<boolean> {
    return detail.runMutation(() => updateCreditNote(targetId, payload), {
      errorFallback: "Failed to update Credit Note draft.",
      onSuccess: async (res) => {
        detail.feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} updated.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleConfirmSubmit(): Promise<void> {
    const target = submitTarget.target;
    if (!target) return;
    await detail.runMutation(() => submitCreditNote(target.id), {
      errorFallback: "Failed to submit Credit Note for approval.",
      onSuccess: async () => {
        submitTarget.close();
        detail.feedback.setNotice(`${target.cn_number} submitted for management approval.`);
        await detail.reload();
      },
    });
  }

  async function handleCancelDraft(targetId: string): Promise<boolean> {
    return detail.runMutation(() => cancelCreditNote(targetId), {
      errorFallback: "Failed to cancel Credit Note draft.",
      onSuccess: async (res) => {
        cancelTarget.close();
        detail.feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} cancelled.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleConfirmPost(): Promise<void> {
    const target = postTarget.target;
    if (!target) return;
    await detail.runMutation(() => postCreditNoteReversal(target.id), {
      errorFallback: "Failed to post Credit Note reversal journal.",
      onSuccess: async () => {
        postTarget.close();
        detail.feedback.setNotice(
          `${target.cn_number} posted and AR reversal journal recorded.`,
        );
        await detail.reload();
      },
    });
  }

  async function handleDownloadPdf(): Promise<void> {
    if (!creditNote) return;
    detail.feedback.setErrorMessage(null);
    setDownloadingPdf(true);
    try {
      const res = await downloadCreditNotePdf(creditNote.id, `${creditNote.cn_number}.pdf`);
      if (!res.ok) {
        detail.feedback.setErrorMessage(res.error ?? "Failed to download Credit Note PDF.");
      }
    } finally {
      setDownloadingPdf(false);
    }
  }

  return {
    ...detail,
    creditNote,
    canSubmit,
    canPost,
    downloadingPdf,
    needsPhysicalReceipt,
    isReadyToPost,
    subtotal,
    taxAmount,
    editTarget,
    submitTarget,
    cancelTarget,
    postTarget,
    printTarget,
    handleUpdateDraft,
    handleConfirmSubmit,
    handleCancelDraft,
    handleConfirmPost,
    handleDownloadPdf,
  };
}
