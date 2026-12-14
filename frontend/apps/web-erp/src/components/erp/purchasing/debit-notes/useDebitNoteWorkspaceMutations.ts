"use client";

import type { DebitNoteDto } from "@japra/api-contract";
import type { useErpWorkspaceWithRedirect } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import {
  cancelDebitNote,
  dispatchDebitNoteReturn,
  downloadDebitNotePdf,
  postDebitNoteAdjustment,
  submitDebitNote,
  updateDebitNote,
  type UpdateDebitNotePayload,
} from "@/lib/workspace/workspaceClient";
import { usePurchasingPdfDownload } from "../shared/usePurchasingPdfDownload";

type WorkspaceBootstrap = ReturnType<typeof useErpWorkspaceWithRedirect>;

export interface UseDebitNoteWorkspaceMutationsParams {
  runMutation: WorkspaceBootstrap["runMutation"];
  feedback: WorkspaceBootstrap["feedback"];
  reload: () => Promise<void>;
  closeCancelTarget: () => void;
}

export function useDebitNoteWorkspaceMutations({
  runMutation,
  feedback,
  reload,
  closeCancelTarget,
}: UseDebitNoteWorkspaceMutationsParams) {
  const { downloadingPdf, handleDownloadPdf } =
    usePurchasingPdfDownload<DebitNoteDto>({
      downloader: (dn, filename) => downloadDebitNotePdf(dn.id, filename),
      getFilename: (dn) => `${dn.dn_number}.pdf`,
      onError: (msg) => feedback.setErrorMessage(msg),
      fallbackError: "Failed to download Debit Note PDF.",
    });

  async function handleUpdateDraft(
    dnId: string,
    payload: UpdateDebitNotePayload,
  ): Promise<boolean> {
    return runMutation(() => updateDebitNote(dnId, payload), {
      errorFallback: "Failed to update draft Debit Note.",
      onSuccess: async (res) => {
        feedback.setNotice(
          `Draft Debit Note ${res.data?.data.dn_number ?? ""} updated.`,
        );
        await reload();
      },
    });
  }

  async function handleSubmitDn(dnId: string) {
    await runMutation(() => submitDebitNote(dnId), {
      errorFallback: "Failed to submit Debit Note.",
      errorTarget: "feedback",
      successNotice: "Debit Note submitted to Approval Inbox.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handleCancelDraft(
    dnId: string,
    reason?: string,
  ): Promise<boolean> {
    return runMutation(() => cancelDebitNote(dnId, reason), {
      errorFallback: "Failed to cancel draft Debit Note.",
      onSuccess: async (res) => {
        closeCancelTarget();
        feedback.setNotice(
          `Draft Debit Note ${res.data?.data.dn_number ?? ""} cancelled.`,
        );
        await reload();
      },
    });
  }

  async function handleDispatchReturn(dnId: string) {
    await runMutation(() => dispatchDebitNoteReturn(dnId), {
      errorFallback: "Failed to dispatch physical return.",
      errorTarget: "feedback",
      successNotice:
        "Physical return dispatched from inventory (DR 2105 GRN Clearing, CR 1130 Inventory).",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  async function handlePostAdjustment(dnId: string) {
    await runMutation(() => postDebitNoteAdjustment(dnId), {
      errorFallback: "Failed to post Debit Note financial adjustment.",
      errorTarget: "feedback",
      successNotice:
        "Debit Note posted to Finance ledger and AP / Supplier Credit updated.",
      onSuccess: async () => {
        await reload();
      },
    });
  }

  return {
    downloadingPdf,
    handleDownloadPdf,
    handleUpdateDraft,
    handleSubmitDn,
    handleCancelDraft,
    handleDispatchReturn,
    handlePostAdjustment,
  };
}
