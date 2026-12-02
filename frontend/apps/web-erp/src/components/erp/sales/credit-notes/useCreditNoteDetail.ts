"use client";

import type { CreditNoteDetailDto } from "@japra/api-contract";
import { useMemo } from "react";
import { computeDocumentCardAmounts } from "@/components/erp/shared/documents/documentAmountUtils";
import { useErpDocumentDetail } from "@/components/erp/shared/documents/useErpDocumentDetail";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  canOperationalMutate,
  hasWorkspacePermission,
} from "@/components/erp/shared/utils/erpPermissions";
import {
  fetchCreditNoteDetail,
  postCreditNoteReversal,
  submitCreditNote,
} from "@/lib/workspace/workspaceClient";

export function useCreditNoteDetail(cnId: string) {
  const detail = useErpDocumentDetail<CreditNoteDetailDto>({
    documentId: cnId,
    fetcher: fetchCreditNoteDetail,
    errorFallback: "Failed to load Credit Note details.",
  });

  const submitTarget = useOverlayTarget<CreditNoteDetailDto>();
  const postTarget = useOverlayTarget<CreditNoteDetailDto>();
  const printTarget = useOverlayTarget<CreditNoteDetailDto>();

  const creditNote = detail.data;
  const canSubmit = canOperationalMutate(detail.context, "sales.create_order");
  const canPost =
    hasWorkspacePermission(detail.context, "sales.verify_ar") ||
    hasWorkspacePermission(detail.context, "finance.journal_create");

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

  return {
    ...detail,
    creditNote,
    canSubmit,
    canPost,
    needsPhysicalReceipt,
    isReadyToPost,
    subtotal,
    taxAmount,
    submitTarget,
    postTarget,
    printTarget,
    handleConfirmSubmit,
    handleConfirmPost,
  };
}
