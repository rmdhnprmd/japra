"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { useState } from "react";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import {
  deleteCoaAccount,
  updateCoaAccount,
  updateCoaAccountStatus,
  type UpdateCoaAccountPayload,
} from "@/lib/workspace/workspaceClient";

type ErpFeedbackHandle = ReturnType<typeof useErpFeedback>;

export function useCoaDirectoryActions(
  feedback: ErpFeedbackHandle,
  reload: () => Promise<void>,
) {
  const mutation = useErpMutation(feedback, { errorTarget: "local" });
  const editOverlay = useOverlayTarget<CoaAccountDto>();
  const [statusTarget, setStatusTarget] = useState<CoaAccountDto | null>(null);
  const deleteOverlay = useOverlayTarget<CoaAccountDto>();

  function openEdit(account: CoaAccountDto) {
    mutation.clearError();
    editOverlay.openWith(account);
  }

  function closeEdit() {
    mutation.clearError();
    editOverlay.close();
  }

  function openStatus(account: CoaAccountDto) {
    mutation.clearError();
    setStatusTarget(account);
  }

  function closeStatus() {
    mutation.clearError();
    setStatusTarget(null);
  }

  function openDelete(account: CoaAccountDto) {
    mutation.clearError();
    deleteOverlay.openWith(account);
  }

  function closeDelete() {
    mutation.clearError();
    deleteOverlay.close();
  }

  async function saveEdit(
    accountId: string,
    payload: UpdateCoaAccountPayload,
  ): Promise<boolean> {
    return mutation.runMutation(() => updateCoaAccount(accountId, payload), {
      errorFallback: "Failed to update COA account.",
      onSuccess: async (res) => {
        const updatedCode = res.data?.data.code ?? editOverlay.target?.code ?? "";
        feedback.setNotice(`COA [${updatedCode}] updated.`);
        await reload();
      },
    });
  }

  async function confirmStatus(
    account: CoaAccountDto,
    nextActive: boolean,
  ): Promise<void> {
    const ok = await mutation.runMutation(
      () => updateCoaAccountStatus(account.id, { is_active: nextActive }),
      {
        errorFallback: nextActive
          ? "Failed to reactivate COA account."
          : "Failed to archive COA account.",
        successNotice: `COA [${account.code}] ${nextActive ? "reactivated" : "archived"}.`,
        onSuccess: async () => {
          await reload();
        },
      },
    );
    if (ok) setStatusTarget(null);
  }

  async function confirmDelete(account: CoaAccountDto): Promise<void> {
    const ok = await mutation.runMutation(() => deleteCoaAccount(account.id), {
      errorFallback: "Failed to delete COA account.",
      successNotice: `COA [${account.code}] deleted.`,
      onSuccess: async () => {
        await reload();
      },
    });
    if (ok) deleteOverlay.close();
  }

  return {
    submitting: mutation.submitting,
    errorMessage: mutation.errorMessage,
    editingAccount: editOverlay.target,
    editModalOpen: editOverlay.open,
    clearEditAccount: editOverlay.clear,
    statusTarget,
    deletingAccount: deleteOverlay.target,
    deleteModalOpen: deleteOverlay.open,
    clearDeleteAccount: deleteOverlay.clear,
    openEdit,
    closeEdit,
    openStatus,
    closeStatus,
    openDelete,
    closeDelete,
    saveEdit,
    confirmStatus,
    confirmDelete,
  };
}
