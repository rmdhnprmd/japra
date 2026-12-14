"use client";

import type { CreditNoteDto } from "@japra/api-contract";
import { useState } from "react";
import type { UpdateDraftCreditNotePayload } from "@/components/erp/sales/credit-notes/CreditNoteEditModal";
import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelCreditNote,
  downloadCreditNotePdf,
  postCreditNoteReversal,
  submitCreditNote,
  updateCreditNote,
} from "@/lib/workspace/workspaceClient";

type WorkspaceBootstrap = ReturnType<typeof useErpWorkspaceWithRedirect>;

export interface UseCreditNoteWorkspaceMutationsParams {
  runMutation: WorkspaceBootstrap["runMutation"];
  feedback: WorkspaceBootstrap["feedback"];
  reload: () => Promise<void>;
  closeCancelTarget: () => void;
}

/**
 * Coordinates draft mutations, workflow transitions, and PDF downloads for Credit Notes workspace.
 */
export function useCreditNoteWorkspaceMutations({
  runMutation,
  feedback,
  reload,
  closeCancelTarget,
}: UseCreditNoteWorkspaceMutationsParams) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  async function handleUpdateDraft(
    cnId: string,
    payload: UpdateDraftCreditNotePayload,
  ): Promise<boolean> {
    return runMutation(() => updateCreditNote(cnId, payload), {
      errorFallback: "Failed to update draft Credit Note.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} updated.`,
        );
        await reload();
      },
    });
  }

  async function handleSubmitCn(cnId: string) {
    await runMutation(() => submitCreditNote(cnId), {
      errorFallback: "Failed to submit Credit Note.",
      errorTarget: "feedback",
      successNotice: "Credit Note submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleCancelDraft(cnId: string): Promise<boolean> {
    return runMutation(() => cancelCreditNote(cnId), {
      errorFallback: "Failed to cancel draft Credit Note.",
      onSuccess: async (res) => {
        closeCancelTarget();
        feedback.setNotice(
          `Draft Credit Note ${res.data?.data.cn_number ?? ""} cancelled.`,
        );
        await reload();
      },
    });
  }

  async function handlePostReversal(cnId: string) {
    await runMutation(() => postCreditNoteReversal(cnId), {
      errorFallback: "Failed to post Credit Note AR reversal.",
      errorTarget: "feedback",
      successNotice:
        "Credit Note AR reversal posted (Debit 4102 Sales Returns, Credit 1120 AR).",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleDownloadPdf(cn: CreditNoteDto) {
    feedback.setErrorMessage(null);
    setDownloadingId(cn.id);
    try {
      const res = await downloadCreditNotePdf(cn.id, `${cn.cn_number}.pdf`);
      if (!res.ok) {
        feedback.setErrorMessage(
          res.error ?? "Failed to download the Credit Note PDF.",
        );
      }
    } finally {
      setDownloadingId(null);
    }
  }

  return {
    downloadingId,
    handleUpdateDraft,
    handleSubmitCn,
    handleCancelDraft,
    handlePostReversal,
    handleDownloadPdf,
  };
}
